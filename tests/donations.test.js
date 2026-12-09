// Tests for donation listing rules, claims and status tracking.
import { describe, it, expect } from 'vitest';
import {
  createDonation, isEligible, claimDonation, completeDonation, donationStatus, remainingQuantity,
} from '../src/donations.js';
import { ValidationError } from '../src/error-handler.js';

const NOW = new Date('2025-03-10T12:00:00');
const form = {
  foodName: 'Veg Biryani', quantity: '40', preparedAt: '2025-03-10T10:00', deadline: '2025-03-10T14:00',
  safetyVerified: true, eligible: true,
};
const listed = () => createDonation(form, NOW);

describe('donations', () => {
  // Scenario: creates a donation with no claims.
  it('creates a donation with no claims', () => {
    const donation = listed();
    expect(donation).toMatchObject({ foodName: 'Veg Biryani', quantity: 40, claims: [], completed: false });
    expect(donationStatus(donation, NOW)).toBe('available');
  });

  // Scenario: treats a verified, open donation as eligible.

  it('treats a verified, open donation as eligible', () => {
    expect(isEligible(listed(), NOW)).toBe(true);
    expect(isEligible({ ...listed(), safetyVerified: false }, NOW)).toBe(false);
  });

  // Scenario: refuses to list food without safety confirmation.

  it('refuses to list food without safety confirmation', () => {
    expect(() => createDonation({ ...form, safetyVerified: false }, NOW)).toThrow(/safely|safe handling/i);
  });

  // Scenario: rejects a donation whose deadline has passed.

  it('rejects a donation whose deadline has passed', () => {
    expect(() => createDonation({ ...form, deadline: '2025-03-10T11:00' }, NOW)).toThrow(ValidationError);
  });

  // Scenario: rejects a collection window longer than the safe limit.

  it('rejects a collection window longer than the safe limit', () => {
    expect(() => createDonation({ ...form, deadline: '2025-03-10T18:00' }, NOW)).toThrow(/within 6 hours/);
  });

  // Scenario: rejects invalid quantities.

  it('rejects invalid quantities', () => {
    expect(() => createDonation({ ...form, quantity: '0' }, NOW)).toThrow(ValidationError);
    expect(() => createDonation({ ...form, quantity: '-3' }, NOW)).toThrow(ValidationError);
  });

  // Scenario: supports partial claims.

  it('supports partial claims', () => {
    const claimed = claimDonation(listed(), { organization: 'Hope Foundation', quantity: '15' }, NOW);
    expect(remainingQuantity(claimed)).toBe(25);
    expect(donationStatus(claimed, NOW)).toBe('partially_claimed');
  });

  // Scenario: prevents claiming more than the remaining quantity.

  it('prevents claiming more than the remaining quantity', () => {
    const claimed = claimDonation(listed(), { organization: 'Hope Foundation', quantity: '15' }, NOW);
    expect(() => claimDonation(claimed, { organization: 'City Food Bank', quantity: '26' }, NOW)).toThrow(/cannot exceed 25/);
  });

  // Scenario: moves from claimed to completed and then to expired when unclaimed.

  it('moves from claimed to completed and then to expired when unclaimed', () => {
    const full = claimDonation(listed(), { organization: 'Seva Kitchen', quantity: '40' }, NOW);
    expect(donationStatus(full, NOW)).toBe('claimed');
    expect(donationStatus(completeDonation(full, NOW), NOW)).toBe('completed');
    expect(donationStatus(listed(), new Date('2025-03-10T15:00:00'))).toBe('expired');
    expect(() => claimDonation(listed(), { organization: 'Late NGO', quantity: '5' }, new Date('2025-03-10T15:00:00')))
      .toThrow(/expired/);
  });
});
