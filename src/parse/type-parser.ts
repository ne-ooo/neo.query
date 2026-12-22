/**
 * Type parsing utilities for converting strings to their appropriate types
 */

import type { ParseOptions, QueryValue } from '../types.js'

const SCIENTIFIC_NOTATION_REGEX = /^-?\d+\.?\d*e[+-]?\d+$/i

/**
 * Parse a string value to its appropriate type based on options
 *
 * @param value - String value to parse
 * @param options - Parse options
 * @returns Parsed value (string, number, boolean, or null)
 *
 * @example
 * ```ts
 * parseType('123', { parseNumbers: true }) // => 123
 * parseType('true', { parseBooleans: true }) // => true
 * parseType('null', { parseNulls: true }) // => null
 * parseType('hello', {}) // => 'hello'
 * ```
 */
export function parseType(value: string, options: ParseOptions): QueryValue {
  // Parse null
  if (options.parseNulls && value === 'null') {
    return null
  }

  // Parse booleans
  if (options.parseBooleans) {
    if (value === 'true') return true
    if (value === 'false') return false
  }

  // Parse numbers
  if (options.parseNumbers) {
    if (typeof value === 'string') {
      if (value.length > 0) {
        const c0 = value.charCodeAt(0)
        // Only strings starting with '-', '0'-'9', or 'I' ('Infinity') can match
        // String(Number(value)) === value or SCIENTIFIC_NOTATION_REGEX.
        if (c0 === 0x2d || (c0 >= 0x30 && c0 <= 0x39) || c0 === 0x49) {
          const num = Number(value)
          if (!Number.isNaN(num)) {
            if (String(num) === value) {
              return num
            }
            if (
              (value.indexOf('e') !== -1 || value.indexOf('E') !== -1)
              && SCIENTIFIC_NOTATION_REGEX.test(value)
            ) {
              return num
            }
          }
        }
      }
    } else {
      const num = Number(value)
      if (!Number.isNaN(num) && (value as string).trim() !== '') {
        if (String(num) === (value as unknown) || SCIENTIFIC_NOTATION_REGEX.test(value)) {
          return num
        }
      }
    }
  }

  // Return as string if no type conversion applied
  return value
}
