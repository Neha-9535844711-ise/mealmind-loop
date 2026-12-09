// Tests for input validation: names, quantities, costs, dates and the combined field validator.
import { describe, it, expect } from 'vitest';
import {
  parseFoodName, parseQuantity, parseCost, parseDate, parseDateTime, validateFields, quantityRule,
} from '../src/validation.js';
import { ValidationError } from '../src/error-handler.js';

describe('validation', () => {
  // Scenario: rejects an empty food name.
  it('rejects an empty food name', () => {
    expect(parseFoodName('   ').error).toBe('Food name is required.');
  });

  // Scenario: rejects a food name containing markup characters.

  it('rejects a food name containing markup characters', () => {
    expect(parseFoodName('<img src=x>').error).toMatch(/Food name must be/);
  });

  // Scenario: accepts and normalises a valid food name.

  it('accepts and normalises a valid food name', () => {
    expect(parseFoodName('  Paneer   Butter Masala ').value).toBe('Paneer Butter Masala');
  });

  // Scenario: rejects negative, fractional and non-numeric quantities.

  it('rejects negative, fractional and non-numeric quantities', () => {
    expect(parseQuantity('-4', { label: 'Served' }).error).toBe('Served cannot be negative.');
    expect(parseQuantity('2.5').error).toMatch(/whole number/);
    expect(parseQuantity('abc').error).toMatch(/must be a number/);
  });

  // Scenario: rejects invalid costs and accepts two-decimal costs.

  it('rejects invalid costs and accepts two-decimal costs', () => {
    expect(parseCost('-1').error).toMatch(/negative/);
    expect(parseCost('12.345').error).toMatch(/up to 2 decimals/);
    expect(parseCost('12.5').value).toBe(12.5);
  });

  // Scenario: rejects impossible and future dates.

  it('rejects impossible and future dates', () => {
    const now = new Date('2025-03-10T09:00:00');
    expect(parseDate('2025-02-30', { now }).error).toMatch(/real calendar date/);
    expect(parseDate('10/03/2025', { now }).error).toMatch(/valid date/);
    expect(parseDate('2025-03-11', { now }).error).toMatch(/future/);
    expect(parseDate('2025-03-10', { now }).value).toBe('2025-03-10');
  });

  // Scenario: parses a valid date-time and rejects an impossible one.

  it('parses a valid date-time and rejects an impossible one', () => {
    expect(parseDateTime('2025-03-10T14:30').value).toBe(new Date(2025, 2, 10, 14, 30).getTime());
    expect(parseDateTime('2025-03-10T25:00').error).toBeDefined();
  });

  // Scenario: collects every field error in one ValidationError.

  it('collects every field error in one ValidationError', () => {
    const rules = { name: (raw) => ({ value: raw }), amount: quantityRule('Amount') };
    expect(() => validateFields({ name: 'x', amount: '-1' }, rules)).toThrow(ValidationError);
    try {
      validateFields({ name: 'x', amount: '' }, rules);
    } catch (error) {
      expect(Object.keys(error.errors)).toEqual(['amount']);
    }
  });
});
