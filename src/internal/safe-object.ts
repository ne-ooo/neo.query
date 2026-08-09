/**
 * Object helpers for data derived from untrusted query strings.
 */

const BLOCKED_KEY_SEGMENTS = new Set([
  '__proto__',
  'constructor',
  'prototype',
])

/**
 * Create a dictionary without inherited properties or prototype setters.
 */
export function createSafeRecord<T extends object>(): T {
  return Object.create(null) as T
}

/**
 * Check only properties owned by an object.
 */
export function hasOwn(object: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(object, key)
}

/**
 * Reject path segments that can traverse or mutate JavaScript prototypes.
 */
export function isBlockedKeySegment(segment: string): boolean {
  return BLOCKED_KEY_SEGMENTS.has(segment)
}

/**
 * Check whether every segment in a property path is safe to access.
 */
export function isSafeKeyPath(segments: readonly string[]): boolean {
  return segments.every((segment) => !isBlockedKeySegment(segment))
}
