// Tests for waste calculations and waste record validation.
import { describe, it, expect } from 'vitest';
import { calculateWaste, createWasteRecord } from '../src/waste.js';
import { ValidationError } from '../src/error-handler.js';

const NOW = new Date('2025-03-10T12:00:00');
const form = { foodName: 'Dal Rice', date: '2025-03-10', prepared: '100', served: '80', remaining: '20', costPerUnit: '5' };

describe('waste', () => {
  // Scenario: calculates wasted quantity as prepared minus served.
  it('calculates wasted quantity as prepared minus served', () => {
    expect(calculateWaste({ prepared: 100, served: 80, costPerUnit: 5 }).waste).toBe(20);
  });

  // Scenario: calculates the waste percentage.

  it('calculates the waste percentage', () => {
    expect(calculateWaste({ prepared: 80, served: 60, costPerUnit: 1 }).wastePercent).toBe(25);
  });

  // Scenario: calculates the financial loss.

  it('calculates the financial loss', () => {
    expect(calculateWaste({ prepared: 100, served: 80, costPerUnit: 5.5 }).loss).toBe(110);
  });

  // Scenario: handles zero preparation without dividing by zero.

  it('handles zero preparation without dividing by zero', () => {
    expect(calculateWaste({ prepared: 0, served: 0, costPerUnit: 5 })).toEqual({ waste: 0, wastePercent: 0, loss: 0 });
  });

  // Scenario: rejects negative quantities and served above prepared.

  it('rejects negative quantities and served above prepared', () => {
    expect(() => calculateWaste({ prepared: -1, served: 0, costPerUnit: 1 })).toThrow(ValidationError);
    expect(() => calculateWaste({ prepared: 10, served: 11, costPerUnit: 1 })).toThrow(/cannot exceed/);
  });

  // Scenario: builds a full record from valid form values.

  it('builds a full record from valid form values', () => {
    const record = createWasteRecord(form, NOW);
    expect(record).toMatchObject({ foodName: 'Dal Rice', waste: 20, wastePercent: 20, loss: 100 });
  });

  // Scenario: rejects a form where served plus remaining differs from prepared.

  it('rejects a form where served plus remaining differs from prepared', () => {
    expect(() => createWasteRecord({ ...form, remaining: '5' }, NOW)).toThrow(/must equal/);
    expect(() => createWasteRecord({ ...form, prepared: '-100' }, NOW)).toThrow(ValidationError);
  });
});
