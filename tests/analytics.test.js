// Tests for the analytics calculations behind the dashboard and charts.
import { describe, it, expect } from 'vitest';
import {
  summarize, donationSummary, weeklyDemand, monthlyWasteCost, improvementTrend, wasteReduction, dishDemand,
} from '../src/analytics.js';
import { calculateAccuracy } from '../src/history.js';
import { createDonation, claimDonation } from '../src/donations.js';

const NOW = new Date('2025-03-10T12:00:00');
const waste = [
  { foodName: 'Dosa', date: '2025-03-03', prepared: 100, served: 80, waste: 20, loss: 100 },
  { foodName: 'Dosa', date: '2025-03-04', prepared: 100, served: 90, waste: 10, loss: 50 },
  { foodName: 'Rice', date: '2025-04-05', prepared: 50, served: 50, waste: 0, loss: 0 },
];
const donation = (quantity) => createDonation({
  foodName: 'Biryani', quantity, preparedAt: '2025-03-10T10:00', deadline: '2025-03-10T14:00',
  safetyVerified: true, eligible: true,
}, NOW);

describe('analytics', () => {
  // Scenario: totals meals prepared and served.
  it('totals meals prepared and served', () => {
    expect(summarize(waste)).toMatchObject({ prepared: 250, served: 220 });
  });

  // Scenario: calculates the overall waste percentage and loss.

  it('calculates the overall waste percentage and loss', () => {
    expect(summarize(waste)).toMatchObject({ waste: 30, wastePercent: 12, loss: 150 });
    expect(summarize([]).wastePercent).toBe(0);
  });

  // Scenario: counts donations by status.

  it('counts donations by status', () => {
    const claimed = claimDonation(donation('30'), { organization: 'Hope', quantity: '30' }, NOW);
    const summary = donationSummary([donation('20'), claimed], NOW);
    expect(summary).toMatchObject({ total: 2, availableCount: 1, availableQuantity: 20, claimedCount: 1, claimedQuantity: 30 });
  });

  // Scenario: calculates prediction accuracy.

  it('calculates prediction accuracy', () => {
    expect(calculateAccuracy(90, 100)).toBe(90);
    expect(calculateAccuracy(250, 100)).toBe(0);
    expect(calculateAccuracy(0, 0)).toBe(100);
  });

  // Scenario: groups served meals by weekday and by dish.

  it('groups served meals by weekday and by dish', () => {
    const weekly = weeklyDemand(waste);
    expect(weekly.served[0]).toBe(80);
    expect(weekly.served[1]).toBe(90);
    expect(dishDemand(waste)).toEqual({ labels: ['Dosa', 'Rice'], values: [170, 50] });
  });

  // Scenario: sums waste cost per month.

  it('sums waste cost per month', () => {
    expect(monthlyWasteCost(waste)).toEqual({ labels: ['2025-03', '2025-04'], values: [150, 0] });
  });

  // Scenario: measures accuracy improvement and waste reduction over time.

  it('measures accuracy improvement and waste reduction over time', () => {
    const feedback = [80, 82, 90, 94].map((accuracy, i) => ({ date: `2025-03-0${i + 1}`, accuracy }));
    expect(improvementTrend(feedback)).toEqual({ first: 81, last: 92, change: 11 });
    expect(wasteReduction(waste).reduction).toBeGreaterThan(0);
  });
});
