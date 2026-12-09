// Pure analytics helpers: they turn stored records into the numbers and chart series shown in the app.
import { donationStatus, claimedQuantity, remainingQuantity, STATUS_LABELS } from './donations.js';

export const WEEK_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SUNDAY_FIRST = ['Sunday', ...WEEK_ORDER.slice(0, 6)];

/** Round to a fixed number of decimal places. */
export function roundTo(value, places = 1) {
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Arithmetic mean; an empty list gives 0. */
export function mean(values) {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

const total = (records, key) => records.reduce((sum, record) => sum + (Number(record[key]) || 0), 0);

/** Group records into a Map keyed by keyFn(record). */
function groupBy(records, keyFn) {
  const groups = new Map();
  for (const record of records) {
    const key = keyFn(record);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  return groups;
}

const weekdayOf = (date) => SUNDAY_FIRST[new Date(`${date}T00:00:00`).getDay()];
const byDate = (a, b) => a.date.localeCompare(b.date);

/** Overall totals for waste records. */
export function summarize(records) {
  const prepared = total(records, 'prepared');
  const waste = total(records, 'waste');
  return {
    prepared,
    served: total(records, 'served'),
    waste,
    wastePercent: prepared === 0 ? 0 : roundTo((waste / prepared) * 100, 1),
    loss: roundTo(total(records, 'loss'), 2),
  };
}

/** Prepared and served totals per weekday. */
export function weeklyDemand(records) {
  const grouped = groupBy(records, (record) => weekdayOf(record.date));
  const sumFor = (day, key) => total(grouped.get(day) ?? [], key);
  return {
    labels: WEEK_ORDER,
    served: WEEK_ORDER.map((day) => sumFor(day, 'served')),
    prepared: WEEK_ORDER.map((day) => sumFor(day, 'prepared')),
  };
}

/** Daily waste quantity and waste percentage in date order. */
export function wasteTrend(records) {
  const days = [...groupBy(records, (record) => record.date)].sort(([a], [b]) => a.localeCompare(b));
  return {
    labels: days.map(([date]) => date),
    waste: days.map(([, rows]) => total(rows, 'waste')),
    percent: days.map(([, rows]) => summarize(rows).wastePercent),
  };
}

/** Meals served per dish, highest first. */
export function dishDemand(records) {
  const rows = [...groupBy(records, (record) => record.foodName)].map(([name, items]) => [name, total(items, 'served')]);
  rows.sort((a, b) => b[1] - a[1]);
  return { labels: rows.map(([name]) => name), values: rows.map(([, served]) => served) };
}

/** Financial loss per calendar month (YYYY-MM). */
export function monthlyWasteCost(records) {
  const months = [...groupBy(records, (record) => record.date.slice(0, 7))].sort(([a], [b]) => a.localeCompare(b));
  return { labels: months.map(([month]) => month), values: months.map(([, rows]) => roundTo(total(rows, 'loss'), 2)) };
}

/** Prediction accuracy per feedback record in date order. */
export function accuracySeries(feedback) {
  const sorted = [...feedback].sort(byDate);
  return { labels: sorted.map((item) => item.date), values: sorted.map((item) => item.accuracy) };
}

/** Mean prediction accuracy across all feedback. */
export function averageAccuracy(feedback) {
  return roundTo(mean(feedback.map((item) => item.accuracy)), 1);
}

/** Compare accuracy in the older half of feedback with the newer half. */
export function improvementTrend(feedback) {
  const values = accuracySeries(feedback).values;
  if (values.length < 2) return { first: 0, last: 0, change: 0 };
  const middle = Math.floor(values.length / 2);
  const first = roundTo(mean(values.slice(0, middle)), 1);
  const last = roundTo(mean(values.slice(values.length - middle)), 1);
  return { first, last, change: roundTo(last - first, 1) };
}

/** Compare the waste rate of the older half of recorded days with the newer half. */
export function wasteReduction(records) {
  const dates = [...new Set(records.map((record) => record.date))].sort();
  if (dates.length < 2) return { from: 0, to: 0, reduction: 0 };
  const cutoff = dates[Math.floor(dates.length / 2)];
  const from = summarize(records.filter((record) => record.date < cutoff)).wastePercent;
  const to = summarize(records.filter((record) => record.date >= cutoff)).wastePercent;
  return { from, to, reduction: from === 0 ? 0 : roundTo(((from - to) / from) * 100, 1) };
}

/** Counts and quantities for the donation board. */
export function donationSummary(donations, now = new Date()) {
  const counts = Object.fromEntries(Object.keys(STATUS_LABELS).map((status) => [status, 0]));
  let availableQuantity = 0;
  for (const donation of donations) {
    const status = donationStatus(donation, now);
    counts[status] += 1;
    if (status === 'available' || status === 'partially_claimed') availableQuantity += remainingQuantity(donation);
  }
  return {
    total: donations.length,
    counts,
    availableCount: counts.available + counts.partially_claimed,
    availableQuantity,
    claimedCount: counts.claimed + counts.completed,
    claimedQuantity: donations.reduce((sum, donation) => sum + claimedQuantity(donation), 0),
  };
}

/** Newest-first activity feed merged from waste, donation and feedback records. */
export function recentActivities(waste, donations, feedback, limit = 6) {
  const events = [
    ...waste.map((r) => ({ kind: 'waste', at: r.createdAt, text: `Logged ${r.foodName}: ${r.prepared} prepared, ${r.served} served` })),
    ...donations.map((r) => ({ kind: 'donation', at: r.createdAt, text: `Listed ${r.quantity} portions of ${r.foodName}` })),
    ...feedback.map((r) => ({ kind: 'feedback', at: r.createdAt, text: `${r.foodName} forecast was ${r.accuracy}% accurate` })),
  ];
  return events.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
