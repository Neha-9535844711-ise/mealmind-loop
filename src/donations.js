// Surplus food redistribution: listing rules, claim rules, status tracking and the donations screen.
// Leftover food is never assumed safe: listing requires explicit safety confirmation and a valid deadline.
import { KEYS, loadCollection, addRecord, updateRecord } from './storage.js';
import { ValidationError, notify } from './error-handler.js';
import { parseFoodName, parseName, parseQuantity, parseDateTime, parseConfirmation, validateFields } from './validation.js';
import { buildForm } from '../components/food-form.js';
import { buildDonationCard } from '../components/donation-card.js';
import { h, setChildren } from '../components/navigation.js';

// Cooked food must be collected within this many hours of preparation.
export const MAX_HOLD_HOURS = 6;
const HOUR_MS = 3600000;

export const STATUS_LABELS = {
  available: 'Available',
  partially_claimed: 'Partially claimed',
  claimed: 'Claimed',
  completed: 'Completed',
  expired: 'Expired',
};

/** Total portions claimed so far. */
export const claimedQuantity = (donation) => donation.claims.reduce((sum, claim) => sum + claim.quantity, 0);

/** Portions still unclaimed. */
export const remainingQuantity = (donation) => donation.quantity - claimedQuantity(donation);

/** Derive the current status from claims, completion and the collection deadline. */
export function donationStatus(donation, now = new Date()) {
  if (donation.completed) return 'completed';
  const claimed = claimedQuantity(donation);
  if (claimed >= donation.quantity) return 'claimed';
  if (now.getTime() > new Date(donation.deadline).getTime()) return 'expired';
  return claimed > 0 ? 'partially_claimed' : 'available';
}

/** A donation is eligible only when safety was verified, eligibility confirmed and the deadline is open. */
export function isEligible(donation, now = new Date()) {
  return donation.safetyVerified === true && donation.eligible === true
    && now.getTime() <= new Date(donation.deadline).getTime();
}

/** Check time-related rules; returns a map of field errors (empty when everything is fine). */
function timeErrors(clean, now) {
  const errors = {};
  if (clean.preparedAt > now.getTime()) errors.preparedAt = 'Preparation time cannot be in the future.';
  if (clean.deadline <= now.getTime()) errors.deadline = 'The collection deadline has already passed.';
  else if (clean.deadline <= clean.preparedAt) errors.deadline = 'The deadline must be after the preparation time.';
  else if (clean.deadline - clean.preparedAt > MAX_HOLD_HOURS * HOUR_MS) {
    errors.deadline = `Food must be collected within ${MAX_HOLD_HOURS} hours of preparation.`;
  }
  return errors;
}

/** Validate a listing and return a donation record (without id). */
export function createDonation(values, now = new Date()) {
  const clean = validateFields(values, {
    foodName: parseFoodName,
    quantity: (raw) => parseQuantity(raw, { label: 'Quantity', min: 1, max: 5000 }),
    preparedAt: (raw) => parseDateTime(raw, 'Preparation time'),
    deadline: (raw) => parseDateTime(raw, 'Collection deadline'),
    safetyVerified: (raw) => parseConfirmation(raw, 'Confirm safe handling and storage before listing.'),
    eligible: (raw) => parseConfirmation(raw, 'Mark the food as eligible for redistribution.'),
  });
  // Time rules run after field rules so the user sees every problem at once.
  const errors = timeErrors(clean, now);
  if (Object.keys(errors).length > 0) throw new ValidationError(errors);
  return {
    foodName: clean.foodName,
    quantity: clean.quantity,
    preparedAt: new Date(clean.preparedAt).toISOString(),
    deadline: new Date(clean.deadline).toISOString(),
    safetyVerified: true,
    eligible: true,
    claims: [],
    completed: false,
  };
}

/** Add a claim and return the updated donation. Over-claiming and expired claims are rejected. */
export function claimDonation(donation, values, now = new Date()) {
  // Expired, fully claimed and completed listings can never be claimed again.
  const status = donationStatus(donation, now);
  if (status !== 'available' && status !== 'partially_claimed') {
    throw new ValidationError({ quantity: `This donation is ${STATUS_LABELS[status].toLowerCase()} and cannot be claimed.` });
  }
  const clean = validateFields(values, {
    organization: (raw) => parseName(raw, 'Organisation'),
    quantity: (raw) => parseQuantity(raw, { label: 'Quantity', min: 1, max: remainingQuantity(donation) }),
  });
  // Claims are appended, never edited, so the claim history stays auditable.
  const claim = { organization: clean.organization, quantity: clean.quantity, claimedAt: now.toISOString() };
  return { ...donation, claims: [...donation.claims, claim] };
}

/** Mark a fully claimed donation as collected. */
export function completeDonation(donation, now = new Date()) {
  if (donationStatus(donation, now) !== 'claimed') {
    throw new ValidationError({ status: 'Only fully claimed donations can be marked as collected.' });
  }
  return { ...donation, completed: true };
}

const FIELDS = [
  { name: 'foodName', label: 'Food name', placeholder: 'e.g. Dal Rice Thali', maxlength: 60 },
  { name: 'quantity', label: 'Quantity (portions)', type: 'number', min: 1, step: 1 },
  { name: 'preparedAt', label: 'Preparation time', type: 'datetime-local' },
  { name: 'deadline', label: 'Collection deadline', type: 'datetime-local', hint: `Within ${MAX_HOLD_HOURS} hours of preparation.` },
  { name: 'safetyVerified', label: 'I verified the food was handled and stored safely.', type: 'checkbox' },
  { name: 'eligible', label: 'Mark this food as eligible for redistribution.', type: 'checkbox' },
];

/** Persist the result of a pure donation operation, then tell the user. */
function applyChange(id, change, message) {
  const donation = loadCollection(KEYS.donations).find((item) => item.id === id);
  if (!donation) throw new ValidationError({ quantity: 'This donation no longer exists.' });
  const updated = change(donation);
  updateRecord(KEYS.donations, id, updated);
  notify(message);
}

/** Mount the redistribution screen; returns a refresh function that redraws the donation cards. */
export function mountDonations(root) {
  // Cards are rebuilt on refresh; status is recomputed from the clock each time.
  const listSlot = h('div', { class: 'donation-grid' });
  const handlers = {
    onClaim: (id, values) => applyChange(id, (d) => claimDonation(d, values), 'Claim recorded.'),
    onComplete: (id) => applyChange(id, (d) => completeDonation(d), 'Donation marked as collected.'),
  };
  const form = buildForm({
    id: 'donation-form',
    fields: FIELDS,
    submitLabel: 'List surplus food',
    onSubmit: (values) => {
      addRecord(KEYS.donations, createDonation(values));
      notify('Surplus food listed for collection.');
    },
  });
  root.append(form, h('h3', { class: 'section-title' }, 'Donation board'), listSlot);
  return function refresh() {
    const now = new Date();
    const cards = loadCollection(KEYS.donations)
      .sort((a, b) => b.deadline.localeCompare(a.deadline))
      .map((donation) => {
        const status = donationStatus(donation, now);
        const claimed = claimedQuantity(donation);
        const view = { donation, status, label: STATUS_LABELS[status], claimed, remaining: donation.quantity - claimed };
        return buildDonationCard(view, handlers);
      });
    setChildren(listSlot, cards.length > 0 ? cards : h('p', { class: 'empty' }, 'Nothing listed yet. Add surplus food above.'));
  };
}
