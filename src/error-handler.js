// Central error handling for MEALMIND LOOP.
// Errors are never swallowed: they are kept in an in-memory log and pushed to every UI listener.

/** Raised when user input is invalid. `errors` maps field names to readable messages. */
export class ValidationError extends Error {
  constructor(errors) {
    super(Object.values(errors).join(' '));
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

/** Raised when browser storage cannot be read or written. */
export class StorageError extends Error {
  constructor(message, cause) {
    super(message, { cause });
    this.name = 'StorageError';
  }
}

const listeners = new Set();
const errorLog = [];
const MAX_LOG_SIZE = 50;

/** Register a listener for user-facing messages; returns an unsubscribe function. */
export function onMessage(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Store an error in the bounded in-memory log and return the log entry. */
function recordError(error, context) {
  const entry = {
    context,
    name: error?.name ?? 'Error',
    message: error?.message ?? String(error),
    at: new Date().toISOString(),
  };
  errorLog.push(entry);
  if (errorLog.length > MAX_LOG_SIZE) errorLog.shift();
  return entry;
}

/** Deliver a message to every listener; a failing listener is logged instead of hiding the message. */
function emit(message) {
  for (const listener of listeners) {
    try {
      listener(message);
    } catch (listenerError) {
      recordError(listenerError, 'message-listener');
    }
  }
}

/** Show a success (or info) message to the user. */
export function notify(text, type = 'success') {
  emit({ type, text });
}

/** Log an error and tell the user. Expected error types show their own message; others stay generic. */
export function reportError(error, context = 'application') {
  const entry = recordError(error, context);
  const expected = error instanceof ValidationError || error instanceof StorageError;
  emit({ type: 'error', text: expected ? entry.message : 'Something went wrong. Please try again.' });
  return entry;
}

/** Copy of the recent error log (used by tests and diagnostics). */
export function getErrorLog() {
  return [...errorLog];
}

/** Empty the error log. */
export function clearErrorLog() {
  errorLog.length = 0;
}
