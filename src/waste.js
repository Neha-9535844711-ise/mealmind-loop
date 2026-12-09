// Food waste tracking: calculations, validation and the waste tracker screen.
import { KEYS, loadCollection, addRecord, deleteRecord } from './storage.js';
import { ValidationError, notify } from './error-handler.js';
import { parseFoodName, parseCost, parseDate, quantityRule, validateFields, toISODate } from './validation.js';
import { roundTo } from './analytics.js';
import { buildForm } from '../components/food-form.js';
import { h, setChildren, buildTable, formatCurrency } from '../components/navigation.js';

/**
 * Waste = prepared - served; waste % = waste / prepared x 100; loss = waste x cost per unit.
 * A zero preparation quantity gives 0 % rather than dividing by zero.
 */
export function calculateWaste({ prepared, served, costPerUnit }) {
  const numbers = [prepared, served, costPerUnit];
  if (!numbers.every((n) => Number.isFinite(n) && n >= 0)) {
    throw new ValidationError({ prepared: 'Quantities and cost must be non-negative numbers.' });
  }
  if (served > prepared) throw new ValidationError({ served: 'Served quantity cannot exceed the quantity prepared.' });
  const waste = prepared - served;
  return {
    waste,
    wastePercent: prepared === 0 ? 0 : roundTo((waste / prepared) * 100, 1),
    loss: roundTo(waste * costPerUnit, 2),
  };
}

/** Validate raw form values and return a complete waste record (without id). */
export function createWasteRecord(values, now = new Date()) {
  const clean = validateFields(values, {
    foodName: parseFoodName,
    prepared: quantityRule('Quantity prepared'),
    served: quantityRule('Quantity served'),
    remaining: quantityRule('Quantity remaining'),
    costPerUnit: parseCost,
    date: (raw) => parseDate(raw, { label: 'Date', now }),
  });
  // calculateWaste also rejects served quantities above prepared.
  const results = calculateWaste(clean);
  if (clean.served + clean.remaining !== clean.prepared) {
    throw new ValidationError({ remaining: 'Quantity served plus remaining must equal the quantity prepared.' });
  }
  return { ...clean, ...results };
}

// Form field definitions; the date picker cannot go past today.
const FIELDS = [
  { name: 'foodName', label: 'Food name', placeholder: 'e.g. Vegetable Biryani', maxlength: 60 },
  { name: 'date', label: 'Date', type: 'date', value: toISODate(new Date()), max: toISODate(new Date()) },
  { name: 'prepared', label: 'Quantity prepared', type: 'number', min: 0, step: 1 },
  { name: 'served', label: 'Quantity served', type: 'number', min: 0, step: 1 },
  { name: 'remaining', label: 'Quantity remaining', type: 'number', min: 0, step: 1 },
  { name: 'costPerUnit', label: 'Cost per unit (INR)', type: 'number', min: 0, step: 0.01 },
];

const COLUMNS = [
  { key: 'date', label: 'Date' },
  { key: 'foodName', label: 'Food' },
  { key: 'prepared', label: 'Prepared' },
  { key: 'served', label: 'Served' },
  { key: 'waste', label: 'Wasted' },
  { key: 'wastePercent', label: 'Waste %', format: (value) => `${value}%` },
  { key: 'loss', label: 'Loss', format: (value) => formatCurrency(value) },
];

/** Mount the waste tracker; returns a refresh function that redraws the records table. */
export function mountWaste(root) {
  const tableSlot = h('div');
  const form = buildForm({
    id: 'waste-form',
    fields: FIELDS,
    submitLabel: 'Save waste record',
    onSubmit: (values) => {
      // Validation errors thrown here are shown inline by the form builder.
      const record = createWasteRecord(values);
      addRecord(KEYS.waste, record);
      notify(`Saved: ${record.waste} portions wasted (${record.wastePercent}%), loss ${formatCurrency(record.loss)}.`);
    },
  });
  root.append(form, h('h3', { class: 'section-title' }, 'Latest records'), tableSlot);
  return function refresh() {
    // Newest first and capped at 30 rows to keep the table readable.
    const latest = loadCollection(KEYS.waste)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30);
    const remove = (row) => h('button', {
      type: 'button',
      class: 'btn btn-ghost',
      onclick: () => {
        deleteRecord(KEYS.waste, row.id);
        notify('Record deleted.', 'info');
      },
    }, 'Delete');
    setChildren(tableSlot, buildTable(COLUMNS, latest, { actions: remove, emptyText: 'No waste records yet. Add your first one above.' }));
  };
}
