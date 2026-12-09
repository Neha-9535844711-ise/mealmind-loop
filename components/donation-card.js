// Card for one surplus-food listing: status, progress, claims and the claim form.
import { h, formatDateTime } from './navigation.js';
import { buildForm } from './food-form.js';

const CLAIM_FIELDS = [
  { name: 'organization', label: 'Organisation', placeholder: 'e.g. City Food Bank', maxlength: 60 },
  { name: 'quantity', label: 'Portions to claim', type: 'number', min: 1, step: 1 },
];

/**
 * Render a donation. `view` carries precomputed values (donation, status, label, claimed, remaining);
 * `handlers.onClaim(id, values)` and `handlers.onComplete(id)` perform the actual changes.
 */
export function buildDonationCard(view, handlers) {
  const { donation, status, label, claimed, remaining } = view;
  const claimable = status === 'available' || status === 'partially_claimed';
  const claimList = donation.claims.map((claim) => h('li', {}, `${claim.organization}: ${claim.quantity} portions`));
  return h(
    'article',
    { class: `card donation-card status-${status}` },
    h('header', { class: 'donation-head' }, h('h4', {}, donation.foodName), h('span', { class: `badge badge-${status}` }, label)),
    h('p', { class: 'donation-meta' }, `${claimed} of ${donation.quantity} portions claimed, ${remaining} remaining`),
    h('progress', { max: donation.quantity, value: claimed, 'aria-label': 'Claimed share' }),
    h(
      'dl',
      { class: 'donation-times' },
      h('dt', {}, 'Prepared'),
      h('dd', {}, formatDateTime(donation.preparedAt)),
      h('dt', {}, 'Collect by'),
      h('dd', {}, formatDateTime(donation.deadline)),
    ),
    claimList.length > 0 ? h('ul', { class: 'claim-list' }, claimList) : null,
    claimable ? buildForm({
      id: `claim-${donation.id}`,
      fields: CLAIM_FIELDS,
      submitLabel: 'Claim food',
      className: 'inline-form',
      onSubmit: (values) => handlers.onClaim(donation.id, values),
    }) : null,
    status === 'claimed'
      ? h('button', { type: 'button', class: 'btn btn-green', onclick: () => handlers.onComplete(donation.id) }, 'Mark collected')
      : null,
  );
}
