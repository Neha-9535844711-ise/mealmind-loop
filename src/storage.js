// Persistence layer built on browser localStorage.
// Note: localStorage is private to one browser on one device. It is NOT shared between users or machines.
import { StorageError, reportError } from './error-handler.js';

export const KEYS = {
  waste: 'mealmind.waste',
  predictions: 'mealmind.predictions',
  donations: 'mealmind.donations',
  feedback: 'mealmind.feedback',
};
export const SEEDED_FLAG = 'mealmind.seeded';

const changeListeners = new Set();

/** Subscribe to storage changes; returns an unsubscribe function. */
export function onDataChange(listener) {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

/** Tell subscribers a collection changed; a failing subscriber is reported, not ignored. */
function notifyChange(key) {
  for (const listener of changeListeners) {
    try {
      listener(key);
    } catch (error) {
      reportError(error, 'storage-listener');
    }
  }
}

/** Return the localStorage object or throw a StorageError when the browser blocks it. */
export function store() {
  if (!globalThis.localStorage) throw new StorageError('Browser storage is not available.');
  return globalThis.localStorage;
}

/** Read a list of records. Missing data gives []; corrupted data is reported and ignored. */
export function loadCollection(key) {
  let raw;
  try {
    raw = store().getItem(key);
  } catch (error) {
    reportError(new StorageError(`Could not read ${key}.`, error), 'storage');
    return [];
  }
  if (raw === null) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new TypeError('Stored value is not a list.');
    return parsed;
  } catch (error) {
    reportError(new StorageError(`Saved data for ${key} was corrupted and has been ignored.`, error), 'storage');
    return [];
  }
}

/** Overwrite a collection and notify subscribers. */
export function saveCollection(key, records) {
  try {
    store().setItem(key, JSON.stringify(records));
  } catch (error) {
    throw new StorageError(`Could not save ${key}: ${error.message}`, error);
  }
  notifyChange(key);
}

/** Collision-resistant identifier from the Web Crypto API. */
export function createId() {
  return globalThis.crypto.randomUUID();
}

/** Append a record, adding an id and creation time unless the record already has them. */
export function addRecord(key, record) {
  const saved = { id: createId(), createdAt: new Date().toISOString(), ...record };
  saveCollection(key, [...loadCollection(key), saved]);
  return saved;
}

/** Find one record by id (undefined when absent). */
export function getRecord(key, id) {
  return loadCollection(key).find((record) => record.id === id);
}

/** Merge changes into an existing record. Throws StorageError if the id is unknown. */
export function updateRecord(key, id, changes) {
  const records = loadCollection(key);
  const index = records.findIndex((record) => record.id === id);
  if (index === -1) throw new StorageError(`Record ${id} was not found in ${key}.`);
  records[index] = { ...records[index], ...changes, id };
  saveCollection(key, records);
  return records[index];
}

/** Remove a record by id. Returns true when something was deleted. */
export function deleteRecord(key, id) {
  const records = loadCollection(key);
  const remaining = records.filter((record) => record.id !== id);
  if (remaining.length === records.length) return false;
  saveCollection(key, remaining);
  return true;
}
