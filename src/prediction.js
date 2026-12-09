// Rule-based demand prediction. This is a transparent predictive-analytics engine built from weighted
// averages and multipliers; it is NOT a trained AI or machine-learning model.
import { KEYS, loadCollection, addRecord } from './storage.js';
import { ValidationError, notify } from './error-handler.js';
import { DAYS, parseFoodName, parseChoice, quantityRule, validateFields, toISODate } from './validation.js';
import { roundTo, mean } from './analytics.js';
import { buildForm } from '../components/food-form.js';
import { h, setChildren, statCard, buildTable } from '../components/navigation.js';

// Weekday multipliers relative to a typical midweek day.
export const DAY_FACTORS = {
  Monday: 0.95, Tuesday: 0.95, Wednesday: 1, Thursday: 1.02, Friday: 1.1, Saturday: 1.2, Sunday: 1.12,
};
// Special-event multipliers: festivals and weddings raise demand, exams and holidays lower it.
export const EVENT_FACTORS = { none: 1, festival: 1.25, sports: 1.12, wedding: 1.35, exam: 0.88, holiday: 0.8 };

/** Feedback records for one dish, oldest first. */
const forDish = (feedback, foodName) => feedback
  .filter((item) => item.foodName.toLowerCase() === foodName.toLowerCase())
  .sort((a, b) => a.date.localeCompare(b.date));

/** Average actual meals served over the most recent feedback entries, or null without history. */
export function historicalAverage(feedback, foodName, limit = 7) {
  const recent = forDish(feedback, foodName).slice(-limit);
  return recent.length === 0 ? null : roundTo(mean(recent.map((item) => item.actualServed)), 2);
}

/** Average signed error of past forecasts, clamped to +/-25 %. Positive means forecasts were too low. */
export function feedbackCorrection(feedback, foodName, limit = 5) {
  const errors = forDish(feedback, foodName).slice(-limit).filter((i) => i.predicted > 0)
    .map((item) => (item.actualServed - item.predicted) / item.predicted);
  return Math.max(-0.25, Math.min(0.25, mean(errors)));
}

/** Typical size of past errors (5 % to 30 %, default 10 %); wider spread means a larger safety buffer. */
export function volatility(feedback, foodName, limit = 7) {
  const errors = forDish(feedback, foodName).slice(-limit).filter((i) => i.actualServed > 0)
    .map((item) => Math.abs(item.predicted - item.actualServed) / item.actualServed);
  return errors.length === 0 ? 0.1 : Math.max(0.05, Math.min(0.3, mean(errors)));
}

/** Label the direction of change versus the previous demand (5 % dead band). */
export function calculateTrend(predicted, previous) {
  if (previous === 0) return predicted > 0 ? 'rising' : 'stable';
  const change = (predicted - previous) / previous;
  if (change > 0.05) return 'rising';
  return change < -0.05 ? 'falling' : 'stable';
}

/** Turn validated inputs plus feedback history into a forecast. */
export function predictDemand(input, feedback = []) {
  const numbers = [input.previousDemand, input.previousServed, input.previousLeftovers, input.expectedCustomers];
  if (!numbers.every((n) => Number.isFinite(n) && n >= 0)) {
    throw new ValidationError({ previousDemand: 'Demand inputs must be non-negative numbers.' });
  }
  const dayFactor = DAY_FACTORS[input.day] ?? 1;
  const eventFactor = EVENT_FACTORS[input.event] ?? 1;
  // Served meals are closer to real demand than the last forecast, so they carry more weight.
  let base = input.previousDemand * 0.4 + input.previousServed * 0.6;
  const history = historicalAverage(feedback, input.foodName);
  if (history !== null) base = base * 0.5 + history * 0.5;
  // Leftovers suggest the last forecast was too high, so remove a quarter of them.
  base -= input.previousLeftovers * 0.25;
  if (input.expectedCustomers > 0) base = base * 0.7 + input.expectedCustomers * 0.3;
  const correction = feedbackCorrection(feedback, input.foodName);
  const predicted = Math.max(0, Math.round(base * dayFactor * eventFactor * (1 + correction * 0.5)));
  const spread = volatility(feedback, input.foodName);
  const recommended = Math.ceil(predicted * (1 + spread / 2));
  const highCase = Math.ceil(predicted * (1 + spread));
  return {
    predicted,
    recommended,
    expectedSurplus: recommended - predicted,
    expectedShortage: Math.max(0, highCase - recommended),
    trend: calculateTrend(predicted, input.previousDemand),
    dayFactor,
    eventFactor,
    correction,
  };
}

/** Validate raw form values into numeric prediction input. */
export function parsePredictionInput(values) {
  return validateFields(values, {
    foodName: parseFoodName,
    day: (raw) => parseChoice(raw, DAYS, 'Day of week'),
    previousDemand: quantityRule('Previous demand'),
    previousServed: quantityRule('Previous meals served'),
    previousLeftovers: quantityRule('Previous leftovers'),
    event: (raw) => parseChoice(raw, Object.keys(EVENT_FACTORS), 'Special event'),
    expectedCustomers: quantityRule('Expected customers'),
  });
}

const EVENT_OPTIONS = Object.keys(EVENT_FACTORS).map((key) => ({ value: key, label: key === 'none' ? 'No special event' : key }));
const FIELDS = [
  { name: 'foodName', label: 'Food name', placeholder: 'e.g. Vegetable Biryani', maxlength: 60 },
  { name: 'day', label: 'Day of the week', type: 'select', options: DAYS },
  { name: 'previousDemand', label: 'Previous demand', type: 'number', min: 0, step: 1 },
  { name: 'previousServed', label: 'Previous meals served', type: 'number', min: 0, step: 1 },
  { name: 'previousLeftovers', label: 'Previous leftovers', type: 'number', min: 0, step: 1 },
  { name: 'event', label: 'Special event', type: 'select', options: EVENT_OPTIONS },
  { name: 'expectedCustomers', label: 'Expected customers for this dish', type: 'number', min: 0, step: 1, hint: 'Enter 0 if unknown.' },
];

/** Show a forecast as stat cards plus an explanation of the multipliers used. */
function renderResult(slot, input, result) {
  const signed = `${result.correction >= 0 ? '+' : ''}${roundTo(result.correction * 100, 1)}%`;
  setChildren(
    slot,
    h('h3', {}, `Forecast for ${input.foodName} on ${input.day}`),
    h(
      'div',
      { class: 'result-grid' },
      statCard('Predicted demand', result.predicted, { note: 'portions' }),
      statCard('Recommended preparation', result.recommended, { tone: 'green', note: 'portions' }),
      statCard('Expected surplus', result.expectedSurplus, { tone: 'amber', note: 'portions' }),
      statCard('Shortage risk', result.expectedShortage, { tone: 'red', note: 'if demand runs high' }),
      statCard('Demand trend', result.trend, { note: 'versus previous demand' }),
    ),
    h('p', { class: 'muted' }, `Day factor x${result.dayFactor}, event factor x${result.eventFactor}, feedback correction ${signed}.`),
  );
}

const COLUMNS = [
  { key: 'date', label: 'Date' },
  { key: 'foodName', label: 'Food' },
  { key: 'day', label: 'Day' },
  { key: 'predicted', label: 'Predicted' },
  { key: 'recommended', label: 'Prepare' },
  { key: 'resolved', label: 'Status', format: (value) => (value ? 'Reviewed' : 'Awaiting feedback') },
];

/** Mount the prediction screen; returns a refresh function for the saved-forecast table. */
export function mountPrediction(root) {
  const placeholder = h('p', { class: 'empty' }, 'Your forecast appears here.');
  const resultSlot = h('section', { class: 'card result-slot', 'aria-live': 'polite' }, placeholder);
  const tableSlot = h('div');
  const form = buildForm({
    id: 'prediction-form',
    fields: FIELDS,
    submitLabel: 'Predict demand',
    resetOnSuccess: false,
    onSubmit: (values) => {
      const input = parsePredictionInput(values);
      const result = predictDemand(input, loadCollection(KEYS.feedback));
      addRecord(KEYS.predictions, {
        foodName: input.foodName, day: input.day, date: toISODate(new Date()),
        predicted: result.predicted, recommended: result.recommended, resolved: false,
      });
      renderResult(resultSlot, input, result);
      notify(`Forecast saved: prepare ${result.recommended} portions.`);
    },
  });
  root.append(h('div', { class: 'two-col' }, form, resultSlot), h('h3', { class: 'section-title' }, 'Saved forecasts'), tableSlot);
  return function refresh() {
    const rows = loadCollection(KEYS.predictions).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 15);
    setChildren(tableSlot, buildTable(COLUMNS, rows, { emptyText: 'No forecasts yet. Run your first prediction above.' }));
  };
}
