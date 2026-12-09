// Feedback loop: compares each forecast with what really happened and stores the accuracy,
// which the prediction engine then uses to correct future forecasts.
import { KEYS, loadCollection, addRecord, updateRecord } from './storage.js';
import { ValidationError, notify } from './error-handler.js';
import { quantityRule, validateFields } from './validation.js';
import { roundTo, averageAccuracy, improvementTrend } from './analytics.js';
import { buildForm } from '../components/food-form.js';
import { h, setChildren, statCard, buildTable } from '../components/navigation.js';

/** Accuracy in percent: 100 minus the absolute error relative to actual demand (never below 0). */
export function calculateAccuracy(predicted, actual) {
  if (actual === 0) return predicted === 0 ? 100 : 0;
  return roundTo(Math.max(0, 100 - (Math.abs(predicted - actual) / actual) * 100), 1);
}

/** Validate actuals for one forecast and build the feedback record. */
export function buildFeedback(prediction, values) {
  const clean = validateFields(values, {
    actualServed: quantityRule('Actual meals served'),
    actualLeftover: quantityRule('Actual leftovers'),
    actualPrepared: quantityRule('Actual food prepared'),
  });
  if (clean.actualServed + clean.actualLeftover !== clean.actualPrepared) {
    throw new ValidationError({ actualPrepared: 'Prepared quantity must equal meals served plus leftovers.' });
  }
  // Signed error: positive means the forecast was too high, negative too low.
  const signedError = clean.actualServed === 0 ? 0 : ((prediction.predicted - clean.actualServed) / clean.actualServed) * 100;
  return {
    predictionId: prediction.id,
    foodName: prediction.foodName,
    date: prediction.date,
    predicted: prediction.predicted,
    ...clean,
    errorPercent: roundTo(signedError, 1),
    accuracy: calculateAccuracy(prediction.predicted, clean.actualServed),
  };
}

const ACTUAL_FIELDS = [
  { name: 'actualServed', label: 'Actual meals served', type: 'number', min: 0, step: 1 },
  { name: 'actualLeftover', label: 'Actual leftovers', type: 'number', min: 0, step: 1 },
  { name: 'actualPrepared', label: 'Actual food prepared', type: 'number', min: 0, step: 1 },
];

const COLUMNS = [
  { key: 'date', label: 'Date' },
  { key: 'foodName', label: 'Food' },
  { key: 'predicted', label: 'Previous prediction' },
  { key: 'actualServed', label: 'Actual demand' },
  { key: 'errorPercent', label: 'Error', format: (value) => `${value > 0 ? '+' : ''}${value}%` },
  { key: 'accuracy', label: 'Accuracy', format: (value) => `${value}%` },
];

/** Dropdown options listing forecasts that still await feedback. */
function pendingOptions(predictions) {
  const pending = predictions.filter((item) => !item.resolved);
  if (pending.length === 0) return [{ value: '', label: 'No pending forecasts - create one first' }];
  return pending.map((item) => ({ value: item.id, label: `${item.date} - ${item.foodName} (forecast ${item.predicted})` }));
}

/** Save feedback for the chosen forecast and mark the forecast as reviewed. */
function submitFeedback(values) {
  // Feedback must point at a stored forecast so predicted values cannot be forged.
  const prediction = loadCollection(KEYS.predictions).find((item) => item.id === values.predictionId);
  if (!prediction) throw new ValidationError({ predictionId: 'Select a pending forecast first.' });
  const feedback = buildFeedback(prediction, values);
  addRecord(KEYS.feedback, feedback);
  updateRecord(KEYS.predictions, prediction.id, { resolved: true });
  notify(`Feedback saved: the forecast was ${feedback.accuracy}% accurate.`);
}

/** Mount the feedback screen; returns a refresh function that rebuilds the form, summary and table. */
export function mountHistory(root) {
  const formSlot = h('div');
  const summary = h('section', { class: 'stat-grid', 'aria-label': 'Prediction accuracy summary' });
  const tableSlot = h('div');
  root.append(formSlot, summary, h('h3', { class: 'section-title' }, 'Prediction history'), tableSlot);
  return function refresh() {
    // The form is rebuilt each refresh so the dropdown lists only forecasts still pending.
    const feedback = loadCollection(KEYS.feedback);
    const trend = improvementTrend(feedback);
    const options = pendingOptions(loadCollection(KEYS.predictions));
    const select = { name: 'predictionId', label: 'Forecast to review', type: 'select', options };
    setChildren(formSlot, buildForm({
      id: 'feedback-form', fields: [select, ...ACTUAL_FIELDS], submitLabel: 'Save actuals', onSubmit: submitFeedback,
    }));
    setChildren(
      summary,
      statCard('Average accuracy', `${averageAccuracy(feedback)}%`, { tone: 'green' }),
      statCard('Early accuracy', `${trend.first}%`, { note: 'older half of feedback' }),
      statCard('Recent accuracy', `${trend.last}%`, { tone: 'green', note: 'newer half of feedback' }),
      statCard('Improvement', `${trend.change >= 0 ? '+' : ''}${trend.change} pts`, { tone: trend.change >= 0 ? 'green' : 'red' }),
    );
    // Show the 20 most recent entries, newest first.
    const rows = [...feedback].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
    setChildren(tableSlot, buildTable(COLUMNS, rows, { emptyText: 'No feedback yet. Review a forecast above.' }));
  };
}
