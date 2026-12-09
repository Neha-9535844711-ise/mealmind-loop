// Input validation helpers. Each parser returns { value } on success or { error } on failure,
// so a form can collect every problem and report them together.
import { ValidationError } from './error-handler.js';

// Letters, digits and a few punctuation marks; blocks angle brackets, quotes and control characters.
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} '&.,()-]{1,59}$/u;
const NUMBER_PATTERN = /^\d+(\.\d+)?$/;
const COST_PATTERN = /^\d+(\.\d{1,2})?$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MAX_QUANTITY = 100000;
export const MAX_COST = 100000;

const ok = (value) => ({ value });
const fail = (error) => ({ error });

/** Format a Date as a local YYYY-MM-DD string. */
export function toISODate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** True when year/month/day describe a real calendar day (rejects 2024-02-30). */
function isRealDate(year, month, day) {
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

/** Validate a person, food or organisation name. */
export function parseName(raw, label = 'Name') {
  const text = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (text === '') return fail(`${label} is required.`);
  if (!NAME_PATTERN.test(text)) {
    return fail(`${label} must be 2-60 characters using letters, digits, spaces and . , & ' ( ) - only.`);
  }
  return ok(text);
}

export const parseFoodName = (raw) => parseName(raw, 'Food name');

/** Validate a whole-number quantity inside [min, max]. */
export function parseQuantity(raw, { label = 'Quantity', min = 0, max = MAX_QUANTITY, integer = true } = {}) {
  const text = String(raw ?? '').trim();
  if (text === '') return fail(`${label} is required.`);
  if (text.startsWith('-') && NUMBER_PATTERN.test(text.slice(1))) return fail(`${label} cannot be negative.`);
  if (!NUMBER_PATTERN.test(text)) return fail(`${label} must be a number.`);
  const number = Number(text);
  if (integer && !Number.isInteger(number)) return fail(`${label} must be a whole number.`);
  if (number < min) return fail(`${label} must be at least ${min}.`);
  if (number > max) return fail(`${label} cannot exceed ${max}.`);
  return ok(number);
}

/** Build a reusable rule function for validateFields from a label and range options. */
export const quantityRule = (label, options = {}) => (raw) => parseQuantity(raw, { label, ...options });

/** Validate a cost per unit with at most two decimals. */
export function parseCost(raw) {
  const text = String(raw ?? '').trim();
  if (text === '') return fail('Cost per unit is required.');
  if (text.startsWith('-')) return fail('Cost per unit cannot be negative.');
  if (!COST_PATTERN.test(text)) return fail('Cost per unit must be a number with up to 2 decimals.');
  const number = Number(text);
  return number > MAX_COST ? fail(`Cost per unit cannot exceed ${MAX_COST}.`) : ok(number);
}

/** Validate a YYYY-MM-DD date; future dates are rejected unless allowFuture is set. */
export function parseDate(raw, { label = 'Date', allowFuture = false, now = new Date() } = {}) {
  const match = String(raw ?? '').trim().match(DATE_PATTERN);
  if (!match) return fail(`${label} must be a valid date (YYYY-MM-DD).`);
  const [year, month, day] = match.slice(1).map(Number);
  if (year < 2000 || year > 2100 || !isRealDate(year, month, day)) return fail(`${label} is not a real calendar date.`);
  if (!allowFuture && match[0] > toISODate(now)) return fail(`${label} cannot be in the future.`);
  return ok(match[0]);
}

/** Validate a local YYYY-MM-DDTHH:mm value and return it as epoch milliseconds. */
export function parseDateTime(raw, label = 'Date and time') {
  const match = String(raw ?? '').trim().match(DATETIME_PATTERN);
  if (!match) return fail(`${label} must be a valid date and time.`);
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  if (!isRealDate(year, month, day) || hour > 23 || minute > 59) return fail(`${label} is not a real date and time.`);
  return ok(new Date(year, month - 1, day, hour, minute).getTime());
}

/** Validate that a value is one of the allowed options. */
export function parseChoice(raw, options, label = 'Option') {
  const text = String(raw ?? '').trim();
  return options.includes(text) ? ok(text) : fail(`${label} must be one of: ${options.join(', ')}.`);
}

/** Require an explicit tick (used for food-safety confirmations). */
export function parseConfirmation(raw, message) {
  return raw === true || raw === 'on' || raw === 'true' ? ok(true) : fail(message);
}

/** Run a rule per field and return the cleaned values, or throw one ValidationError listing every problem. */
export function validateFields(values, rules) {
  const clean = {};
  const errors = {};
  for (const [field, rule] of Object.entries(rules)) {
    const result = rule(values[field]);
    if (result.error) errors[field] = result.error;
    else clean[field] = result.value;
  }
  if (Object.keys(errors).length > 0) throw new ValidationError(errors);
  return clean;
}
