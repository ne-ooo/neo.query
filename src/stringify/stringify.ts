/**
 * Main stringify function for objects to query strings
 */

import type { StringifiableQuery, StringifyOptions, QueryValue } from '../types.js'
import { defaultEncoder, encodeKey, encodeValue } from './encoder.js'

/**
 * Default stringify options
 */
const DEFAULT_OPTIONS: Required<Omit<StringifyOptions, 'encoder'>> = {
  arrayFormat: 'bracket',
  arraySeparator: ',',
  allowDots: false,
  skipNull: true,
  skipUndefined: true,
  skipEmptyString: false,
  encode: true,
  sort: true,
  strict: true,
  maxDepth: 20,
}

const MAX_STRINGIFY_DEPTH = 100

interface StringifyContext {
  ancestors: WeakSet<object>
  maxDepth: number
}

interface AggregateEncodingContext {
  encodedSeparator: string | undefined
}

function validateStringifyOptions(options: Required<StringifyOptions>): void {
  if (
    !Number.isSafeInteger(options.maxDepth)
    || options.maxDepth < 0
    || options.maxDepth > MAX_STRINGIFY_DEPTH
  ) {
    throw new RangeError(
      `maxDepth must be an integer between 0 and ${MAX_STRINGIFY_DEPTH}`
    )
  }

  if (
    options.arrayFormat === 'separator'
    || options.arrayFormat === 'bracket-separator'
  ) {
    if (!options.arraySeparator) {
      throw new RangeError('arraySeparator must not be empty')
    }
    if (options.arraySeparator.includes('&') || options.arraySeparator.includes('%')) {
      throw new RangeError('arraySeparator must not contain & or %')
    }
  }
}

function enterContainer(
  container: object,
  depth: number,
  context: StringifyContext
): () => void {
  if (depth > context.maxDepth) {
    throw new RangeError(`Stringify depth exceeds maxDepth of ${context.maxDepth}`)
  }
  if (context.ancestors.has(container)) {
    throw new TypeError('Cannot stringify a circular structure')
  }

  context.ancestors.add(container)
  return () => context.ancestors.delete(container)
}

/**
 * Check if a value should be skipped based on options
 *
 * @param value - Value to check
 * @param options - Stringify options
 * @returns true if value should be skipped
 */
function shouldSkipValue(value: QueryValue, options: Required<StringifyOptions>): boolean {
  if (value === null && options.skipNull) return true
  if (value === undefined && options.skipUndefined) return true
  if (value === '' && options.skipEmptyString) return true
  return false
}

/**
 * Convert a value to string for stringification
 *
 * @param value - Value to convert
 * @returns String representation
 */
function valueToString(value: QueryValue): string {
  if (value === null) return 'null'
  if (value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'number') return String(value)
  return String(value)
}

function encodePathSegment(
  segment: string,
  options: Required<StringifyOptions>
): string {
  if (!options.encode) return segment

  const encoded = encodeKey(segment, options.strict, options.encoder)
  return options.allowDots ? encoded.replace(/\./g, '%2E') : encoded
}

function encodePrimitive(
  value: QueryValue,
  options: Required<StringifyOptions>
): string {
  const stringValue = valueToString(value)
  return options.encode
    ? encodeValue(stringValue, options.strict, options.encoder)
    : stringValue
}

function fullyEncode(value: string): string {
  return Array.from(value, (char) => {
    const encoded = defaultEncoder(char)
    return encoded === char
      ? `%${char.charCodeAt(0).toString(16).toUpperCase()}`
      : encoded
  }).join('')
}

function encodeAggregatePrimitive(
  value: QueryValue,
  separator: string,
  aggregateContext: AggregateEncodingContext,
  options: Required<StringifyOptions>
): string {
  const stringValue = valueToString(value)
  if (!options.encode) return stringValue
  if (!stringValue.includes(separator)) {
    return encodeValue(stringValue, options.strict, options.encoder)
  }

  aggregateContext.encodedSeparator ??= fullyEncode(separator)

  return stringValue
    .split(separator)
    .map((part) => encodeValue(part, options.strict, options.encoder))
    .join(aggregateContext.encodedSeparator)
}

function appendParts(target: string[], source: string[]): void {
  for (const part of source) target.push(part)
}

/**
 * Sort object keys
 *
 * @param obj - Object to get sorted keys from
 * @param sort - Sort option (boolean or custom comparator)
 * @returns Sorted array of keys
 */
function getSortedKeys(
  obj: StringifiableQuery,
  sort: boolean | ((a: string, b: string) => number)
): string[] {
  const keys = Object.keys(obj)

  if (typeof sort === 'function') {
    return keys.sort(sort)
  }

  if (sort === true) {
    // Default alphabetical sort
    return keys.sort()
  }

  // No sorting
  return keys
}

/**
 * Stringify a simple (non-nested) object to query string
 *
 * @param obj - Object to stringify
 * @param options - Stringify options
 * @returns Query string
 *
 * @example
 * ```ts
 * stringify({ foo: 'bar', baz: 'qux' })
 * // => 'baz=qux&foo=bar' (sorted alphabetically)
 *
 * stringify({ foo: 'bar', baz: null })
 * // => 'foo=bar' (null skipped by default)
 *
 * stringify({ foo: 'hello world' })
 * // => 'foo=hello%20world' (URI encoded)
 * ```
 */
export function stringify(
  obj: StringifiableQuery,
  options: StringifyOptions = {}
): string {
  // Merge with defaults
  const opts: Required<StringifyOptions> = {
    ...DEFAULT_OPTIONS,
    ...options,
    encoder: options.encoder,
  } as Required<StringifyOptions>

  validateStringifyOptions(opts)

  const context: StringifyContext = {
    ancestors: new WeakSet(),
    maxDepth: opts.maxDepth,
  }
  const leaveRoot = enterContainer(obj, 0, context)

  try {
    // Get sorted keys
    const keys = getSortedKeys(obj, opts.sort)

    // Build query string parts
    const parts: string[] = []

    for (const key of keys) {
      const value = obj[key]

      // Skip undefined/null/empty based on options
      if (shouldSkipValue(value as QueryValue, opts)) {
        continue
      }

      const encodedKey = encodePathSegment(key, opts)

      // Handle arrays
      if (Array.isArray(value)) {
        const arrayParts = stringifyArray(encodedKey, value, opts, context, 1)
        appendParts(parts, arrayParts)
        continue
      }

      // Handle objects (nested)
      if (typeof value === 'object' && value !== null) {
        const nestedParts = stringifyNested(
          encodedKey,
          value as StringifiableQuery,
          opts,
          context,
          1
        )
        appendParts(parts, nestedParts)
        continue
      }

      const encodedValue = encodePrimitive(value as QueryValue, opts)
      parts.push(`${encodedKey}=${encodedValue}`)
    }

    return parts.join('&')
  } finally {
    leaveRoot()
  }
}

/**
 * Stringify an array based on array format option
 *
 * @param key - Array key
 * @param array - Array to stringify
 * @param options - Stringify options
 * @returns Array of query string parts
 */
function stringifyArray(
  key: string,
  array: unknown[],
  options: Required<StringifyOptions>,
  context: StringifyContext,
  depth: number
): string[] {
  const leaveArray = enterContainer(array, depth, context)

  try {
    const parts: string[] = []
    const aggregateFormat = (
      options.arrayFormat === 'comma'
      || options.arrayFormat === 'separator'
      || options.arrayFormat === 'bracket-separator'
    )
    const aggregateSeparator = options.arrayFormat === 'comma'
      ? ','
      : options.arraySeparator
    const aggregateContext: AggregateEncodingContext = {
      encodedSeparator: undefined,
    }
    const aggregateValues: string[] = []

    for (let i = 0; i < array.length; i++) {
      const item = array[i]

      if (shouldSkipValue(item as QueryValue, options)) {
        continue
      }

      if (typeof item === 'object' && item !== null && !Array.isArray(item)) {
        const indexedKey = `${key}[${i}]`
        const nestedParts = stringifyNested(
          indexedKey,
          item as StringifiableQuery,
          options,
          context,
          depth + 1
        )
        appendParts(parts, nestedParts)
        continue
      }

      if (Array.isArray(item)) {
        const indexedKey = `${key}[${i}]`
        const arrayParts = stringifyArray(
          indexedKey,
          item,
          options,
          context,
          depth + 1
        )
        appendParts(parts, arrayParts)
        continue
      }

      const encodedValue = aggregateFormat
        ? encodeAggregatePrimitive(
          item as QueryValue,
          aggregateSeparator,
          aggregateContext,
          options
        )
        : encodePrimitive(item as QueryValue, options)
      if (aggregateFormat) {
        aggregateValues.push(encodedValue)
        continue
      }

      switch (options.arrayFormat) {
        case 'bracket':
          parts.push(`${key}[]=${encodedValue}`)
          break
        case 'index':
          parts.push(`${key}[${i}]=${encodedValue}`)
          break
        case 'repeat':
          parts.push(`${key}=${encodedValue}`)
          break
        default:
          parts.push(`${key}[]=${encodedValue}`)
      }
    }

    if (aggregateValues.length > 0) {
      const aggregateKey = options.arrayFormat === 'bracket-separator'
        ? `${key}[]`
        : key
      parts.push(`${aggregateKey}=${aggregateValues.join(aggregateSeparator)}`)
    }

    return parts
  } finally {
    leaveArray()
  }
}

/**
 * Stringify a nested object
 *
 * @param prefix - Key prefix
 * @param obj - Nested object to stringify
 * @param options - Stringify options
 * @returns Array of query string parts
 */
function stringifyNested(
  prefix: string,
  obj: StringifiableQuery,
  options: Required<StringifyOptions>,
  context: StringifyContext,
  depth: number
): string[] {
  const leaveObject = enterContainer(obj, depth, context)

  try {
    const parts: string[] = []
    const keys = getSortedKeys(obj, options.sort)

    for (const key of keys) {
      const value = obj[key]

      if (shouldSkipValue(value as QueryValue, options)) {
        continue
      }

      const encodedSegment = encodePathSegment(key, options)
      const encodedNestedKey = options.allowDots
        ? `${prefix}.${encodedSegment}`
        : `${prefix}[${encodedSegment}]`

      if (Array.isArray(value)) {
        const arrayParts = stringifyArray(
          encodedNestedKey,
          value,
          options,
          context,
          depth + 1
        )
        appendParts(parts, arrayParts)
        continue
      }

      if (typeof value === 'object' && value !== null) {
        const nestedParts = stringifyNested(
          encodedNestedKey,
          value as StringifiableQuery,
          options,
          context,
          depth + 1
        )
        appendParts(parts, nestedParts)
        continue
      }

      const encodedValue = encodePrimitive(value as QueryValue, options)
      parts.push(`${encodedNestedKey}=${encodedValue}`)
    }

    return parts
  } finally {
    leaveObject()
  }
}
