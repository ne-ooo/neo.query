/**
 * Nested object parsing utilities
 */

import type { ParsedQuery, ParseOptions, QueryValue } from '../types.js'
import { createSafeRecord, hasOwn } from '../internal/safe-object.js'

/**
 * Check if a key represents a nested path
 *
 * @param key - Key to check
 * @param options - Parse options
 * @returns true if key is nested
 *
 * @example
 * ```ts
 * isNestedKey('user[name]')      // => true
 * isNestedKey('user.name', true) // => true (if allowDots)
 * isNestedKey('simple')          // => false
 * ```
 */
export function isNestedKey(key: string, options: ParseOptions): boolean {
  // Check for bracket notation: user[name] or user[0]
  if (key.includes('[') && key.includes(']')) {
    return true
  }

  // Check for dot notation (if allowed)
  if (options.allowDots && key.includes('.')) {
    return true
  }

  return false
}

/**
 * Parse a bracket notation key into path segments
 *
 * @param key - Key with bracket notation
 * @returns Array of path segments
 *
 * @example
 * ```ts
 * parseBracketKey('user[name]')
 * // => ['user', 'name']
 *
 * parseBracketKey('user[address][city]')
 * // => ['user', 'address', 'city']
 *
 * parseBracketKey('items[0]')
 * // => ['items', '0']
 *
 * parseBracketKey('items[]')
 * // => ['items', '']  (empty bracket for array push)
 * ```
 */
export function parseBracketKey(key: string): string[] {
  if (typeof key !== 'string') {
    return parseBracketKeyFallback(key)
  }
  const segments: string[] = []
  const len = key.length
  let inBracket = false
  let segStart = 0

  for (let i = 0; i < len; i++) {
    const code = key.charCodeAt(i)

    if (code === 0x5b) { // '['
      if (i > segStart) {
        segments.push(key.slice(segStart, i))
      }
      segStart = i + 1
      inBracket = true
    } else if (code === 0x5d) { // ']'
      if (inBracket) {
        segments.push(key.slice(segStart, i))
        segStart = i + 1
        inBracket = false
      } else {
        // Standalone ']' outside brackets is ignored; match original char-skipping
        // only by building if non-bracket chars surround it.
        return parseBracketKeyFallback(key)
      }
    }
  }

  if (len > segStart) {
    segments.push(key.slice(segStart))
  }

  return segments
}

function parseBracketKeyFallback(key: string): string[] {
  const segments: string[] = []
  let current = ''
  let inBracket = false

  for (let i = 0; i < key.length; i++) {
    const char = key[i]
    if (char === '[') {
      if (current) {
        segments.push(current)
        current = ''
      }
      inBracket = true
    } else if (char === ']') {
      if (inBracket) {
        segments.push(current)
        current = ''
        inBracket = false
      }
    } else {
      current += char
    }
  }

  if (current) {
    segments.push(current)
  }

  return segments
}

/**
 * Parse a dot notation key into path segments
 *
 * @param key - Key with dot notation
 * @returns Array of path segments
 *
 * @example
 * ```ts
 * parseDotKey('user.name')
 * // => ['user', 'name']
 *
 * parseDotKey('user.address.city')
 * // => ['user', 'address', 'city']
 * ```
 */
export function parseDotKey(key: string): string[] {
  return key.split('.')
}

/**
 * Parse a key into path segments based on notation type
 *
 * @param key - Key to parse
 * @param options - Parse options
 * @returns Array of path segments
 *
 * @example
 * ```ts
 * parseKeySegments('user[name]', {})
 * // => ['user', 'name']
 *
 * parseKeySegments('user.name', { allowDots: true })
 * // => ['user', 'name']
 *
 * parseKeySegments('simple', {})
 * // => ['simple']
 * ```
 */
export function parseKeySegments(key: string, options: ParseOptions): string[] {
  if (!options.allowDots) {
    return key.includes('[') && key.includes(']')
      ? parseBracketKey(key)
      : [key]
  }

  const segments: string[] = []
  let current = ''
  let inBracket = false
  let previousWasDot = false
  let justClosedBracket = false

  for (const char of key) {
    if (char === '[' && !inBracket) {
      if (current) segments.push(current)
      current = ''
      inBracket = true
      previousWasDot = false
      justClosedBracket = false
      continue
    }

    if (char === ']' && inBracket) {
      segments.push(current)
      current = ''
      inBracket = false
      previousWasDot = false
      justClosedBracket = true
      continue
    }

    if (char === '.' && !inBracket) {
      if (current || previousWasDot || segments.length === 0) {
        segments.push(current)
      } else if (!justClosedBracket) {
        segments.push('')
      }
      current = ''
      previousWasDot = true
      justClosedBracket = false
      continue
    }

    current += char
    previousWasDot = false
    justClosedBracket = false
  }

  if (current || previousWasDot) segments.push(current)
  return segments
}

/**
 * Set a value in a nested object using path segments
 *
 * @param obj - Target object
 * @param segments - Path segments
 * @param value - Value to set
 * @param depth - Current depth (for limiting)
 * @param maxDepth - Maximum allowed depth
 * @param arrayIndices - Next append index for each array-like object
 *
 * @example
 * ```ts
 * const obj = {}
 * setNestedValue(obj, ['user', 'name'], 'John', 0, 5)
 * // obj => { user: { name: 'John' } }
 *
 * setNestedValue(obj, ['user', 'age'], 30, 0, 5)
 * // obj => { user: { name: 'John', age: 30 } }
 * ```
 */
export function setNestedValue(
  obj: ParsedQuery,
  segments: string[],
  value: QueryValue,
  depth: number,
  maxDepth: number,
  arrayIndices: WeakMap<ParsedQuery, number | bigint> = new WeakMap()
): void {
  const segCount = segments.length
  let target = obj
  let currentDepth = depth
  let segIndex = 0

  while (segIndex < segCount - 1) {
    if (currentDepth >= maxDepth) {
      const flatKey = segIndex === 0
        ? segments.join('.')
        : segments.slice(segIndex).join('.')
      target[flatKey] = value
      return
    }

    const key = segments[segIndex]!
    let current = hasOwn(target, key) ? target[key] : undefined

    if (typeof current !== 'object' || current === null || Array.isArray(current)) {
      current = createSafeRecord<ParsedQuery>()
      target[key] = current
    }

    target = current as ParsedQuery
    currentDepth += 1
    segIndex += 1
  }

  if (currentDepth >= maxDepth) {
    const seg = segments[segIndex]
    const flatKey = typeof seg === 'string'
      ? seg
      : segIndex === 0
        ? segments.join('.')
        : segments.slice(segIndex).join('.')
    target[flatKey] = value
    return
  }

  const key = segments[segIndex]!

  // Handle array push (empty bracket)
  if (key === '') {
    // Maintain a cursor instead of scanning every existing index per value.
    // Preserve HEAD's numeric increment whenever it advances, falling back to
    // BigInt only when IEEE-754 precision would stall `nextIndex + 1`.
    const stored = arrayIndices.get(target) ?? 0
    if (typeof stored === 'number') {
      let nextIndex = stored
      while (hasOwn(target, String(nextIndex))) {
        const advanced = nextIndex + 1
        if (advanced === nextIndex) {
          let bigIndex = BigInt(nextIndex) + 1n
          while (hasOwn(target, String(bigIndex))) {
            bigIndex += 1n
          }
          target[String(bigIndex)] = value
          arrayIndices.set(target, bigIndex + 1n)
          return
        }
        nextIndex = advanced
      }
      target[String(nextIndex)] = value
      const after = nextIndex + 1
      arrayIndices.set(target, after > nextIndex ? after : BigInt(nextIndex) + 1n)
      return
    }
    let bigIndex = stored
    while (hasOwn(target, String(bigIndex))) {
      bigIndex += 1n
    }
    target[String(bigIndex)] = value
    arrayIndices.set(target, bigIndex + 1n)
    return
  }

  if (hasOwn(target, key)) {
    const existing = target[key]

    // Nested structures always win over scalar values, independent of order.
    if (typeof existing === 'object' && existing !== null && !Array.isArray(existing)) {
      return
    }

    if (Array.isArray(existing)) {
      ;(existing as QueryValue[]).push(value)
    } else {
      target[key] = [existing as QueryValue, value] as QueryValue[]
    }
  } else {
    target[key] = value
  }

  if (isArrayIndex(key)) {
    const currentCursor = arrayIndices.get(target) ?? 0
    const n = Number(key)
    const nextNum = n + 1
    if (nextNum > n) {
      if (typeof currentCursor === 'number') {
        if (nextNum > currentCursor) arrayIndices.set(target, nextNum)
      } else if (BigInt(nextNum) > currentCursor) {
        arrayIndices.set(target, nextNum)
      }
    } else {
      const nextBig = BigInt(key) + 1n
      const curBig = typeof currentCursor === 'bigint'
        ? currentCursor
        : BigInt(currentCursor)
      if (nextBig > curBig) arrayIndices.set(target, nextBig)
    }
  }
}

/**
 * Check if a key represents an array index
 *
 * @param key - Key to check
 * @returns true if key is a numeric index
 *
 * @example
 * ```ts
 * isArrayIndex('0')    // => true
 * isArrayIndex('10')   // => true
 * isArrayIndex('name') // => false
 * isArrayIndex('')     // => false
 * ```
 */
export function isArrayIndex(key: string): boolean {
  if (typeof key !== 'string') {
    const num = parseInt(key as unknown as string, 10)
    return !Number.isNaN(num) && String(num) === (key as unknown as string) && num >= 0
  }
  const len = key.length
  if (len === 0) return false

  const c0 = key.charCodeAt(0)
  if (len === 1) {
    return c0 >= 0x30 && c0 <= 0x39
  }
  if (c0 < 0x31 || c0 > 0x39) return false

  for (let i = 1; i < len; i++) {
    const c = key.charCodeAt(i)
    if (c < 0x30 || c > 0x39) return false
  }

  if (len <= 15) return true

  const num = parseInt(key, 10)
  return !Number.isNaN(num) && String(num) === key && num >= 0
}

function convertKeysToArray(
  obj: ParsedQuery,
  keys: string[]
): ParsedQuery[string][] {
  const len = keys.length
  let needsSort = false
  for (let i = 0; i < len; i++) {
    // ECMAScript OrdinaryOwnPropertyKeys already orders canonical array indices
    // (< 2^32 - 1) in ascending numeric order; any key with length <= 9 is
    // strictly below 10^9 < 2^32 - 1.
    if (keys[i]!.length >= 10) {
      needsSort = true
      break
    }
  }

  if (needsSort) {
    // Compare canonical base-10 integer strings (no leading zeros) without
    // losing precision above Number.MAX_SAFE_INTEGER.
    keys.sort((a, b) => (a.length !== b.length ? a.length - b.length : a < b ? -1 : a > b ? 1 : 0))
  }

  const result: ParsedQuery[string][] = []
  for (let i = 0; i < len; i++) {
    result.push(postProcessValue(obj[keys[i]!]!))
  }
  return result
}

function postProcessValue(value: ParsedQuery[string]): ParsedQuery[string] {
  if (typeof value !== 'object' || value === null) {
    return value
  }

  if (Array.isArray(value)) {
    return value.map((item) =>
      typeof item === 'object' && item !== null
        ? postProcessArrays(item as ParsedQuery)
        : item
    ) as ParsedQuery[string]
  }

  const nested = value as ParsedQuery
  const keys = Object.keys(nested)
  const len = keys.length
  if (len === 0) {
    return createSafeRecord<ParsedQuery>()
  }

  let allArrayIndices = true
  for (let i = 0; i < len; i++) {
    if (!isArrayIndex(keys[i]!)) {
      allArrayIndices = false
      break
    }
  }

  if (allArrayIndices) {
    return convertKeysToArray(nested, keys) as ParsedQuery[string]
  }

  const result = createSafeRecord<ParsedQuery>()
  for (let i = 0; i < len; i++) {
    const key = keys[i]!
    result[key] = postProcessValue(nested[key]!) as ParsedQuery[string]
  }
  return result
}

/**
 * Post-process parsed object to convert numeric-indexed objects to arrays
 *
 * @param obj - Parsed object
 * @returns Processed object with arrays where appropriate
 */
export function postProcessArrays(obj: ParsedQuery): ParsedQuery {
  const result = createSafeRecord<ParsedQuery>()
  const keys = Object.keys(obj)

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!
    result[key] = postProcessValue(obj[key]!) as ParsedQuery[string]
  }

  return result
}
