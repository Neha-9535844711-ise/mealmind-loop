// Tests for the rule-based demand prediction engine.
import { describe, it, expect } from 'vitest';
import {
  predictDemand, historicalAverage, parsePredictionInput, calculateTrend, feedbackCorrection,
} from '../src/prediction.js';
import { ValidationError } from '../src/error-handler.js';

const base = {
  foodName: 'Biryani', day: 'Wednesday', previousDemand: 100, previousServed: 100,
  previousLeftovers: 0, event: 'none', expectedCustomers: 0,
};
const entry = (predicted, actualServed, date) => ({ foodName: 'Biryani', predicted, actualServed, date });

describe('prediction', () => {
  // Scenario: returns the blended previous demand on a neutral day.
  it('returns the blended previous demand on a neutral day', () => {
    const result = predictDemand(base);
    expect(result.predicted).toBe(100);
    expect(result.recommended).toBe(105);
    expect(result.expectedSurplus).toBe(5);
  });

  // Scenario: averages recent actual demand from feedback history.

  it('averages recent actual demand from feedback history', () => {
    const feedback = [entry(80, 80, '2025-03-01'), entry(80, 100, '2025-03-02')];
    expect(historicalAverage(feedback, 'biryani')).toBe(90);
    expect(historicalAverage(feedback, 'Unknown dish')).toBeNull();
  });

  // Scenario: blends history into the forecast.

  it('blends history into the forecast', () => {
    const feedback = [entry(80, 80, '2025-03-01'), entry(80, 80, '2025-03-02')];
    expect(predictDemand(base, feedback).predicted).toBe(90);
  });

  // Scenario: raises the forecast on a Saturday.

  it('raises the forecast on a Saturday', () => {
    expect(predictDemand({ ...base, day: 'Saturday' }).predicted).toBe(120);
  });

  // Scenario: adjusts the forecast for special events.

  it('adjusts the forecast for special events', () => {
    expect(predictDemand({ ...base, event: 'festival' }).predicted).toBe(125);
    expect(predictDemand({ ...base, event: 'exam' }).predicted).toBe(88);
  });

  // Scenario: subtracts part of the previous leftovers and blends expected customers.

  it('subtracts part of the previous leftovers and blends expected customers', () => {
    expect(predictDemand({ ...base, previousLeftovers: 20 }).predicted).toBe(95);
    expect(predictDemand({ ...base, expectedCustomers: 200 }).predicted).toBe(130);
  });

  // Scenario: learns from forecasts that were too low.

  it('learns from forecasts that were too low', () => {
    const feedback = [entry(100, 120, '2025-03-01'), entry(100, 120, '2025-03-02')];
    expect(feedbackCorrection(feedback, 'Biryani')).toBeCloseTo(0.2);
    expect(predictDemand(base, feedback).predicted).toBeGreaterThan(100);
  });

  // Scenario: classifies the demand trend.

  it('classifies the demand trend', () => {
    expect(calculateTrend(120, 100)).toBe('rising');
    expect(calculateTrend(80, 100)).toBe('falling');
    expect(calculateTrend(102, 100)).toBe('stable');
  });

  // Scenario: rejects invalid demand input.

  it('rejects invalid demand input', () => {
    expect(() => parsePredictionInput({ ...base, previousDemand: '-5' })).toThrow(ValidationError);
    expect(() => predictDemand({ ...base, previousServed: Number.NaN })).toThrow(ValidationError);
  });
});
