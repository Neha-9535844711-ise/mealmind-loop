// Shared DOM helpers and the sidebar navigation component.
// Everything is built with createElement and text nodes, so user-supplied text is never parsed as markup.

const CURRENCY = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const NUMBER = new Intl.NumberFormat('en-IN');

/** Append children (strings, nodes, nested arrays) to a node, skipping empty values. */
function appendChildren(node, children) {
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/**
 * Create an element. Attributes starting with "on" become event listeners,
 * "class" sets className, and `true` renders a boolean attribute.
 */
export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on') && typeof value === 'function') node.addEventListener(name.slice(2).toLowerCase(), value);
    else if (name === 'class') node.className = value;
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  appendChildren(node, children);
  return node;
}

/** Replace every child of a node with the given children. */
export function setChildren(node, ...children) {
  node.replaceChildren();
  appendChildren(node, children);
  return node;
}

/** A single dashboard statistic tile. */
export function statCard(label, value, { tone = 'purple', note = '' } = {}) {
  return h(
    'article',
    { class: `stat-card stat-${tone}` },
    h('span', { class: 'stat-label' }, label),
    h('strong', { class: 'stat-value' }, value),
    note ? h('small', { class: 'stat-note' }, note) : null,
  );
}

/** A responsive table. `actions(row)` may return a node for a trailing actions column. */
export function buildTable(columns, rows, { emptyText = 'No records yet.', actions } = {}) {
  if (rows.length === 0) return h('p', { class: 'empty' }, emptyText);
  const head = h('tr', {}, columns.map((col) => h('th', { scope: 'col' }, col.label)), actions ? h('th', {}, 'Actions') : null);
  const body = rows.map((row) => h(
    'tr',
    {},
    columns.map((col) => h('td', { 'data-label': col.label }, col.format ? col.format(row[col.key], row) : row[col.key])),
    actions ? h('td', { 'data-label': 'Actions' }, actions(row)) : null,
  ));
  return h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, head), h('tbody', {}, body)));
}

export const formatCurrency = (amount) => CURRENCY.format(amount);
export const formatNumber = (value) => NUMBER.format(value);

/** Human-friendly date and time from an ISO string. */
export function formatDateTime(iso) {
  return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Sidebar navigation: one hash link per view. */
export function buildNavigation(views) {
  const links = views.map((view) => h(
    'a',
    { href: `#${view.id}`, class: 'nav-link', 'data-view': view.id },
    h('span', { class: 'nav-icon', 'aria-hidden': 'true' }, view.icon),
    h('span', { class: 'nav-text' }, view.label),
  ));
  return h('nav', { 'aria-label': 'Main navigation' }, links);
}

/** Highlight the link for the active view and expose it to assistive technology. */
export function setActiveLink(nav, id) {
  nav.querySelectorAll('.nav-link').forEach((link) => {
    const active = link.dataset.view === id;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}
