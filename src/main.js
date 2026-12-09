// Application entry point: seeds demo data on first launch, mounts every screen and wires navigation.
import '../styles/style.css';
import '../styles/dashboard.css';
import '../styles/responsive.css';
import { KEYS, SEEDED_FLAG, store, saveCollection, createId, loadCollection, onDataChange } from './storage.js';
import { onMessage, reportError } from './error-handler.js';
import { toISODate } from './validation.js';
import { createWasteRecord } from './waste.js';
import { buildFeedback } from './history.js';
import { mountDashboard, mountAnalytics } from './dashboard.js';
import { mountPrediction } from './prediction.js';
import { mountWaste } from './waste.js';
import { mountDonations } from './donations.js';
import { mountHistory } from './history.js';
import { buildNavigation, setActiveLink } from '../components/navigation.js';

const VIEWS = [
  { id: 'dashboard', label: 'Dashboard', icon: '\u25A6', mount: mountDashboard },
  { id: 'prediction', label: 'Demand Prediction', icon: '\u25B2', mount: mountPrediction },
  { id: 'waste', label: 'Food Waste Tracker', icon: '\u25CC', mount: mountWaste },
  { id: 'donations', label: 'Food Redistribution', icon: '\u2665', mount: mountDonations },
  { id: 'history', label: 'Feedback & History', icon: '\u21BB', mount: mountHistory },
  { id: 'analytics', label: 'Analytics', icon: '\u25D4', mount: mountAnalytics },
];

// Demo kitchen used on the very first launch. Values are deterministic so the demo looks the same each time.
const DISHES = [
  { name: 'Vegetable Biryani', base: 120, cost: 45 },
  { name: 'Paneer Butter Masala', base: 80, cost: 60 },
  { name: 'Masala Dosa', base: 100, cost: 30 },
  { name: 'Dal Rice Thali', base: 150, cost: 40 },
];
const WEEKDAY_PATTERN = [1.1, 0.95, 0.95, 1, 1.02, 1.1, 1.2]; // Sunday first, matching Date.getDay()
// Time constants used by the demo-data builders.
const DAY_MS = 86400000;
const HOUR_MS = 3600000;

/** Fourteen days of waste records plus one feedback entry per day, with waste improving over time. */
// Waste improves by one percentage point of over-preparation per day, which gives the demo a visible trend.
function buildDemoHistory(now) {
  const waste = [];
  const feedback = [];
  for (let step = 0; step < 14; step += 1) {
    // Walk forward from 14 days ago to yesterday.
    const day = new Date(now.getTime() - (14 - step) * DAY_MS);
    const date = toISODate(day);
    const createdAt = `${date}T18:00:00.000Z`;
    DISHES.forEach((dish, k) => {
      // Deterministic variation: no random numbers, so the demo looks identical on every launch.
      const served = Math.round(dish.base * WEEKDAY_PATTERN[day.getDay()] + ((step * 7 + k * 3) % 9) - 4);
      const prepared = Math.round(served * (1.24 - step * 0.01));
      const values = { foodName: dish.name, date, prepared, served, remaining: prepared - served, costPerUnit: dish.cost };
      waste.push({ id: createId(), createdAt, ...createWasteRecord(values, now) });
      // One feedback entry per day, rotating through the dishes.
      if (k !== step % DISHES.length) return;
      // Forecast errors alternate high and low and shrink over time, showing the feedback loop learning.
      const sign = step % 2 === 0 ? 1 : -1;
      const predicted = Math.round(served * (1 + sign * (0.16 - step * 0.011)));
      const prediction = { id: `demo-${step}`, foodName: dish.name, date, predicted };
      const actuals = { actualServed: served, actualLeftover: prepared - served, actualPrepared: prepared };
      feedback.push({ id: createId(), createdAt, ...buildFeedback(prediction, actuals) });
    });
  }
  return { waste, feedback };
}

/** Build one donation listing relative to now (hours before/after). */
// Covers all five donation states: available, partial, claimed, completed and expired.
function demoDonation(now, foodName, quantity, preparedAgo, deadlineIn, claims = [], completed = false) {
  const at = (hours) => new Date(now.getTime() + hours * HOUR_MS).toISOString();
  const claimList = claims.map(([organization, amount]) => ({ organization, quantity: amount, claimedAt: at(-preparedAgo + 1) }));
  return {
    id: createId(), createdAt: at(-preparedAgo), foodName, quantity, preparedAt: at(-preparedAgo), deadline: at(deadlineIn),
    safetyVerified: true, eligible: true, claims: claimList, completed,
  };
}

/** Two forecasts for today that still await feedback, so the feedback loop can be demonstrated at once. */
function buildDemoPredictions(now) {
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(now);
  const base = { date: toISODate(now), day: weekday, resolved: false, createdAt: now.toISOString() };
  return [
    { id: createId(), foodName: 'Vegetable Biryani', predicted: 118, recommended: 125, ...base },
    { id: createId(), foodName: 'Dal Rice Thali', predicted: 152, recommended: 160, ...base },
  ];
}

/** Write demo data once, and only when the browser holds no user data. Existing data is never overwritten. */
function seedDemoData(now = new Date()) {
  // Seed only once per browser; the flag also protects data the user later deletes on purpose.
  if (store().getItem(SEEDED_FLAG)) return;
  const hasData = Object.values(KEYS).some((key) => loadCollection(key).length > 0);
  // Never overwrite existing user data.
  if (!hasData) {
    const { waste, feedback } = buildDemoHistory(now);
    saveCollection(KEYS.waste, waste);
    saveCollection(KEYS.feedback, feedback);
    saveCollection(KEYS.predictions, buildDemoPredictions(now));
    saveCollection(KEYS.donations, [
      demoDonation(now, 'Vegetable Biryani', 40, 2, 3),
      demoDonation(now, 'Paneer Butter Masala', 30, 3, 2, [['Hope Foundation', 12]]),
      demoDonation(now, 'Vegetable Biryani', 35, 5, 1, [['Seva Kitchen', 35]]),
      demoDonation(now, 'Dal Rice Thali', 50, 26, -21, [['City Food Bank', 50]], true),
      demoDonation(now, 'Masala Dosa', 25, 30, -25, [['Care Shelter', 10]]),
    ]);
  }
  store().setItem(SEEDED_FLAG, '1');
}

/** Show messages in the toast area for a few seconds. */
function wireToast(toast) {
  // A single timer so a new message replaces the old one cleanly.
  let timer = null;
  onMessage(({ type, text }) => {
    toast.textContent = text;
    toast.className = `toast toast-${type}`;
    toast.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { toast.hidden = true; }, 5000);
  });
}

/** Mount all views, then show the one named in the URL hash. */
function boot() {
  wireToast(document.getElementById('toast'));
  window.addEventListener('error', (event) => reportError(event.error ?? new Error(event.message), 'window'));
  window.addEventListener('unhandledrejection', (event) => reportError(event.reason, 'promise'));
  try {
    seedDemoData();
  } catch (error) {
    reportError(error, 'seed');
  }
  const nav = buildNavigation(VIEWS);
  document.getElementById('nav').append(nav);
  // Each view's mount function returns a refresh function; they are stored by view id.
  const refreshers = new Map();
  for (const view of VIEWS) {
    try {
      refreshers.set(view.id, view.mount(document.getElementById(`body-${view.id}`)));
    } catch (error) {
      reportError(error, `mount-${view.id}`);
    }
  }
  // Track the visible view so only it is redrawn when data changes (hidden charts have no size).
  let active = VIEWS[0].id;
  const show = () => {
    const wanted = location.hash.slice(1);
    active = VIEWS.some((view) => view.id === wanted) ? wanted : VIEWS[0].id;
    document.querySelectorAll('.view').forEach((section) => { section.hidden = section.id !== `view-${active}`; });
    setActiveLink(nav, active);
    refreshers.get(active)?.();
  };
  onDataChange(() => refreshers.get(active)?.());
  window.addEventListener('hashchange', show);
  show();
}


boot();
