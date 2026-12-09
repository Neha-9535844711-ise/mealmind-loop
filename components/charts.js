// Thin wrappers around Chart.js so every chart in the app shares the same look and lifecycle.
import { Chart, registerables } from 'chart.js';
import { h } from './navigation.js';

Chart.register(...registerables);

export const COLORS = {
  purple: '#6d28d9',
  purpleLight: '#a78bfa',
  green: '#16a34a',
  greenLight: '#86efac',
  amber: '#f59e0b',
  red: '#dc2626',
  gray: '#cbd5e1',
};

// Remember each canvas's chart so it can be destroyed before a redraw (prevents leaks and stale data).
const instances = new WeakMap();

/** A card containing a titled canvas; pass it to renderChart later. */
export function chartCard(title, wide = false) {
  return h(
    'article',
    { class: `card chart-card${wide ? ' is-wide' : ''}` },
    h('h3', {}, title),
    h('div', { class: 'chart-box' }, h('canvas', { role: 'img', 'aria-label': title })),
  );
}

/** Build one Chart.js dataset with the app's default styling. */
export function dataset(label, data, color, extra = {}) {
  return { label, data, backgroundColor: color, borderColor: color, borderRadius: 6, tension: 0.35, ...extra };
}

/** Draw (or redraw) a bar, line or doughnut chart inside a chartCard. */
export function renderChart(card, type, labels, datasets, { yMax } = {}) {
  const canvas = card.querySelector('canvas');
  instances.get(canvas)?.destroy();
  const circular = type === 'doughnut';
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 350 },
    plugins: { legend: { display: circular || datasets.length > 1, position: 'bottom' } },
  };
  if (circular) options.cutout = '62%';
  else options.scales = { x: { grid: { display: false } }, y: { beginAtZero: true, max: yMax } };
  instances.set(canvas, new Chart(canvas, { type, data: { labels, datasets }, options }));
}
