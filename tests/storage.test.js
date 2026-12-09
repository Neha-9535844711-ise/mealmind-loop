// Tests for the localStorage persistence layer, including corrupted data handling.
import { describe, it, expect, beforeEach } from 'vitest';
import {
  KEYS, loadCollection, addRecord, updateRecord, deleteRecord, getRecord, onDataChange,
} from '../src/storage.js';
import { getErrorLog, clearErrorLog, StorageError } from '../src/error-handler.js';

beforeEach(() => {
  localStorage.clear();
  clearErrorLog();
});

describe('storage', () => {
  // Scenario: saves a record with a generated id and reads it back.
  it('saves a record with a generated id and reads it back', () => {
    const saved = addRecord(KEYS.waste, { foodName: 'Dosa', prepared: 10 });
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(loadCollection(KEYS.waste)).toEqual([saved]);
  });

  // Scenario: retrieves one record by id.

  it('retrieves one record by id', () => {
    const saved = addRecord(KEYS.waste, { foodName: 'Idli' });
    expect(getRecord(KEYS.waste, saved.id).foodName).toBe('Idli');
    expect(getRecord(KEYS.waste, 'missing')).toBeUndefined();
  });

  // Scenario: updates a record without changing its id.

  it('updates a record without changing its id', () => {
    const saved = addRecord(KEYS.waste, { foodName: 'Rice', served: 5 });
    const updated = updateRecord(KEYS.waste, saved.id, { served: 9, id: 'hacked' });
    expect(updated.served).toBe(9);
    expect(updated.id).toBe(saved.id);
  });

  // Scenario: throws a StorageError when updating an unknown record.

  it('throws a StorageError when updating an unknown record', () => {
    expect(() => updateRecord(KEYS.waste, 'nope', {})).toThrow(StorageError);
  });

  // Scenario: deletes records and reports whether anything was removed.

  it('deletes records and reports whether anything was removed', () => {
    const saved = addRecord(KEYS.waste, { foodName: 'Poha' });
    expect(deleteRecord(KEYS.waste, saved.id)).toBe(true);
    expect(deleteRecord(KEYS.waste, saved.id)).toBe(false);
    expect(loadCollection(KEYS.waste)).toEqual([]);
  });

  // Scenario: reports malformed stored data instead of failing silently.

  it('reports malformed stored data instead of failing silently', () => {
    localStorage.setItem(KEYS.waste, '{not valid json');
    expect(loadCollection(KEYS.waste)).toEqual([]);
    expect(getErrorLog()[0].name).toBe('StorageError');
  });

  // Scenario: rejects stored data that is not a list.

  it('rejects stored data that is not a list', () => {
    localStorage.setItem(KEYS.donations, '{"a":1}');
    expect(loadCollection(KEYS.donations)).toEqual([]);
    expect(getErrorLog()).toHaveLength(1);
  });

  // Scenario: notifies subscribers when data changes.

  it('notifies subscribers when data changes', () => {
    const seen = [];
    const stop = onDataChange((key) => seen.push(key));
    addRecord(KEYS.feedback, { foodName: 'Dal' });
    stop();
    addRecord(KEYS.feedback, { foodName: 'Dal' });
    expect(seen).toEqual([KEYS.feedback]);
  });
});
