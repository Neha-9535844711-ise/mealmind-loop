// Dashboard and analytics screens. Both read live data from storage on every refresh,
// so numbers and charts always match what the user has entered.
import { KEYS, loadCollection } from './storage.js';
import { STATUS_LABELS } from './donations.js';
import {
  summarize, weeklyDemand, wasteTrend, dishDemand, monthlyWasteCost, accuracySeries,
  donationSummary, wasteReduction, recentActivities,
} from './analytics.js';
import { chartCard, renderChart, dataset, COLORS } from '../components/charts.js';
import { h, setChildren, statCard, formatCurrency, formatNumber, formatDateTime } from '../components/navigation.js';

// Doughnut colours follow the order of STATUS_LABELS keys.
const STATUS_COLORS = [COLORS.green, COLORS.greenLight, COLORS.purple, COLORS.purpleLight, COLORS.gray];

/** Load every collection once per refresh. */
function loadAll() {
  return {
    waste: loadCollection(KEYS.waste),
    donations: loadCollection(KEYS.donations),
    feedback: loadCollection(KEYS.feedback),
  };
}

/** Doughnut chart of donations per status. */
function drawDonationStatus(card, donations) {
  const counts = donationSummary(donations).counts;
  const labels = Object.values(STATUS_LABELS);
  const values = Object.keys(STATUS_LABELS).map((status) => counts[status]);
  renderChart(card, 'doughnut', labels, [dataset('Donations', values, STATUS_COLORS, { borderRadius: 0 })]);
}

/** Bar chart of prepared versus served portions per weekday. */
function drawWeekly(card, waste) {
  const weekly = weeklyDemand(waste);
  renderChart(card, 'bar', weekly.labels, [
    dataset('Prepared', weekly.prepared, COLORS.purpleLight),
    dataset('Served', weekly.served, COLORS.purple),
  ]);
}

/** Build the statistic tiles from the current data. */
function buildStats(waste, donations) {
  // Every tile is derived from the same stored collections, so tiles never disagree with the tables.
  const totals = summarize(waste);
  const board = donationSummary(donations);
  const reduction = wasteReduction(waste);
  return [
    statCard('Meals prepared', formatNumber(totals.prepared)),
    statCard('Meals served', formatNumber(totals.served), { tone: 'green' }),
    statCard('Total food waste', formatNumber(totals.waste), { tone: 'amber', note: 'portions' }),
    statCard('Waste percentage', `${totals.wastePercent}%`, { tone: 'amber' }),
    statCard('Estimated financial loss', formatCurrency(totals.loss), { tone: 'red' }),
    statCard('Available donations', formatNumber(board.availableQuantity), {
      tone: 'green', note: `${board.availableCount} open listings`,
    }),
    statCard('Claimed donations', formatNumber(board.claimedCount), { tone: 'green', note: `${board.claimedQuantity} portions claimed` }),
    statCard('Waste reduction', `${reduction.reduction}%`, { tone: 'green', note: `${reduction.from}% to ${reduction.to}% waste rate` }),
  ];
}

/** Mount the dashboard; returns a refresh function. */
export function mountDashboard(root) {
  // Hero banner: states the product purpose immediately for first-time viewers.
  const hero = h(
    'section',
    { class: 'hero' },
    h('h2', {}, 'Predict Better. Cook Smarter. Waste Less.'),
    h('p', {}, 'Forecast how much to cook, record what is left over, and send safe surplus food to people who can use it.'),
  );
  const stats = h('section', { class: 'stat-grid', 'aria-label': 'Key statistics' });
  const weeklyCard = chartCard('Weekly food consumption');
  const trendCard = chartCard('Food waste trend (% of prepared)');
  const donationCard = chartCard('Donation statistics');
  const activity = h('ul', { class: 'activity-list' });
  const activityCard = h('section', { class: 'card' }, h('h3', {}, 'Recent kitchen activities'), activity);
  root.append(hero, stats, h('div', { class: 'chart-grid' }, weeklyCard, trendCard, donationCard), activityCard);
  return function refresh() {
    // Re-read storage on every refresh so edits elsewhere show up without a page reload.
    const { waste, donations, feedback } = loadAll();
    setChildren(stats, buildStats(waste, donations));
    drawWeekly(weeklyCard, waste);
    const trend = wasteTrend(waste);
    renderChart(trendCard, 'line', trend.labels, [dataset('Waste %', trend.percent, COLORS.amber, { fill: false })]);
    drawDonationStatus(donationCard, donations);
    // Newest activity first; the feed mixes waste, donation and feedback events.
    const items = recentActivities(waste, donations, feedback).map((event) => h(
      'li',
      {},
      h('span', { class: `dot dot-${event.kind}`, 'aria-hidden': 'true' }),
      h('span', { class: 'activity-text' }, event.text),
      h('time', { datetime: event.at }, formatDateTime(event.at)),
    ));
    setChildren(activity, items.length > 0 ? items : h('li', { class: 'empty' }, 'No activity yet.'));
  };
}

/** Mount the analytics screen with six charts; returns a refresh function. */
export function mountAnalytics(root) {
  const cards = {
    weekly: chartCard('Weekly food demand'),
    trend: chartCard('Food waste trend (portions)'),
    dishes: chartCard('Dish-wise demand'),
    donations: chartCard('Donation statistics'),
    cost: chartCard('Monthly waste cost (INR)'),
    accuracy: chartCard('Prediction accuracy (%)'),
  };
  root.append(h('div', { class: 'chart-grid two-up' }, Object.values(cards)));
  return function refresh() {
    const { waste, donations, feedback } = loadAll();
    drawWeekly(cards.weekly, waste);
    const trend = wasteTrend(waste);
    renderChart(cards.trend, 'line', trend.labels, [dataset('Waste (portions)', trend.waste, COLORS.red)]);
    const dishes = dishDemand(waste);
    renderChart(cards.dishes, 'bar', dishes.labels, [dataset('Meals served', dishes.values, COLORS.green)]);
    drawDonationStatus(cards.donations, donations);
    const cost = monthlyWasteCost(waste);
    renderChart(cards.cost, 'bar', cost.labels, [dataset('Waste cost', cost.values, COLORS.amber)]);
    const accuracy = accuracySeries(feedback);
    renderChart(cards.accuracy, 'line', accuracy.labels, [dataset('Accuracy', accuracy.values, COLORS.green)], { yMax: 100 });
  };
}
