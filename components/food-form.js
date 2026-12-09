// Generic form builder used by every module. Fields are described as plain objects, which keeps
// markup, validation-message display and submit handling in one reusable place.
import { h } from './navigation.js';
import { ValidationError, reportError } from '../src/error-handler.js';

/** Accept either plain strings or { value, label } objects as select options. */
const normalizeOptions = (options) => options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));

/** Build the input or select element for one field spec. */
function buildControl(spec, id) {
  const common = { id, name: spec.name, 'aria-describedby': `${id}-error` };
  if (spec.type === 'select') {
    const options = normalizeOptions(spec.options).map((o) => h('option', { value: o.value, selected: o.value === spec.value }, o.label));
    return h('select', common, options);
  }
  return h('input', {
    ...common,
    type: spec.type ?? 'text',
    value: spec.value,
    placeholder: spec.placeholder,
    min: spec.min,
    max: spec.max,
    step: spec.step,
    maxlength: spec.maxlength,
    autocomplete: 'off',
  });
}

/** Build a labelled field wrapper with a hint and an error slot. */
function buildField(spec, formId) {
  const id = `${formId}-${spec.name}`;
  const control = buildControl(spec, id);
  const label = h('label', { for: id }, spec.label);
  const error = h('p', { class: 'field-error', id: `${id}-error`, role: 'alert' });
  const hint = spec.hint ? h('small', { class: 'field-hint' }, spec.hint) : null;
  const parts = spec.type === 'checkbox' ? [control, label] : [label, control];
  return h('div', { class: spec.type === 'checkbox' ? 'field field-check' : 'field', 'data-field': spec.name }, parts, hint, error);
}

/** Read the current value of every field (checkboxes give booleans). */
function readValues(form, fields) {
  const values = {};
  for (const spec of fields) {
    const control = form.elements.namedItem(spec.name);
    values[spec.name] = spec.type === 'checkbox' ? control.checked : control.value;
  }
  return values;
}

/** Remove every inline error message. */
function clearErrors(form) {
  form.querySelectorAll('.field').forEach((field) => {
    field.classList.remove('is-invalid');
    field.querySelector('.field-error').textContent = '';
  });
}

/** Show inline errors for the fields named in the map and focus the first one. */
function showErrors(form, errors) {
  let focused = false;
  for (const [name, message] of Object.entries(errors)) {
    const field = form.querySelector(`[data-field="${name}"]`);
    if (!field) continue;
    field.classList.add('is-invalid');
    field.querySelector('.field-error').textContent = message;
    if (!focused) {
      field.querySelector('input, select')?.focus();
      focused = true;
    }
  }
}

/**
 * Build a form. `onSubmit(values)` receives raw strings and may throw a ValidationError,
 * which is shown inline. Any other error goes to the central error handler.
 */
export function buildForm({ id, fields, submitLabel, onSubmit, className = 'card', resetOnSuccess = true }) {
  const form = h('form', { id, class: `form-grid ${className}`, novalidate: true });
  fields.forEach((spec) => form.append(buildField(spec, id)));
  form.append(h('div', { class: 'form-actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, submitLabel)));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors(form);
    try {
      onSubmit(readValues(form, fields));
      if (resetOnSuccess) form.reset();
    } catch (error) {
      if (error instanceof ValidationError) showErrors(form, error.errors);
      else reportError(error, id);
    }
  });
  return form;
}
