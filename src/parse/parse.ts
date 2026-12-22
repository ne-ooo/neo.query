/**
 * Main parse function for query strings
 */

import type { ParsedQuery, ParseOptions, QueryValue } from '../types.js'
import {
  createSafeRecord,
  hasOwn,
  isBlockedKeySegment,
  isSafeKeyPath,
} from '../internal/safe-object.js'
import { splitQuery, splitPair } from '../utils/split.js'
import { decodeValue } from './decoder.js'
import { parseType } from './type-parser.js'
import {
  isNestedKey,
  parseKeySegments,
  setNestedValue,
  postProcessArrays,
} from './nested-parser.js'

/**
 * Default parse options
 */
const DEFAULT_OPTIONS: Required<Omit<ParseOptions, 'decoder'>> = {
  parseNumbers: false,
  parseBooleans: false,
  parseNulls: false,
  allowDots: false,
  allowSemicolon: false,
  arrayFormat: 'bracket',
  arraySeparator: ',',
  depth: 5,
  parameterLimit: 1000,
  maxInputLength: 100_000,
  decode: true,
}

const MAX_PARSE_DEPTH = 100

function validateLimit(value: number, name: string): void {
  if (
    value !== Number.POSITIVE_INFINITY
    && (!Number.isSafeInteger(value) || value < 0)
  ) {
    throw new RangeError(`${name} must be a non-negative safe integer or Infinity`)
  }
}

function validateDepth(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_PARSE_DEPTH) {
    throw new RangeError(
      `depth must be a finite integer between 0 and ${MAX_PARSE_DEPTH}`
    )
  }
}

function validateArraySeparator(options: Required<ParseOptions>): void {
  if (
    options.arrayFormat !== 'separator'
    && options.arrayFormat !== 'bracket-separator'
  ) {
    return
  }

  if (!options.arraySeparator) {
    throw new RangeError('arraySeparator must not be empty')
  }

  if (options.arraySeparator.includes('&') || options.arraySeparator.includes('%')) {
    throw new RangeError('arraySeparator must not contain & or %')
  }
}

function getPairSeparators(options: Required<ParseOptions>): string {
  if (!options.allowSemicolon) return '&'

  const usesSemicolonAsArraySeparator = (
    options.arrayFormat === 'separator'
    || options.arrayFormat === 'bracket-separator'
  ) && options.arraySeparator.includes(';')

  return usesSemicolonAsArraySeparator ? '&' : '&;'
}

function getPairScanLimit(parameterLimit: number): number {
  if (
    parameterLimit === Number.POSITIVE_INFINITY
    || parameterLimit === Number.MAX_SAFE_INTEGER
  ) {
    return parameterLimit
  }

  return parameterLimit + 1
}

export function normalizeParseOptions(
  options: ParseOptions = {}
): Required<ParseOptions> {
  const normalized: Required<ParseOptions> = {
    ...DEFAULT_OPTIONS,
    ...options,
    decoder: options.decoder,
  } as Required<ParseOptions>

  validateDepth(normalized.depth)
  validateLimit(normalized.parameterLimit, 'parameterLimit')
  validateLimit(normalized.maxInputLength, 'maxInputLength')
  validateArraySeparator(normalized)

  return normalized
}

function splitRawValues(
  rawKey: string,
  rawValue: string,
  options: Required<ParseOptions>
): string[] {
  switch (options.arrayFormat) {
    case 'comma':
      return rawValue.split(',')
    case 'separator':
      return rawValue.split(options.arraySeparator)
    case 'bracket-separator':
      return rawKey.endsWith('[]')
        ? rawValue.split(options.arraySeparator)
        : [rawValue]
    default:
      return [rawValue]
  }
}

function isStructuredValue(value: ParsedQuery[string]): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function setSimpleValue(
  result: ParsedQuery,
  key: string,
  value: QueryValue
): void {
  if (!hasOwn(result, key)) {
    result[key] = value
    return
  }

  const existing = result[key]

  // Nested structures always win over scalar values, independent of order.
  if (isStructuredValue(existing)) return

  if (Array.isArray(existing)) {
    ;(existing as QueryValue[]).push(value)
  } else {
    result[key] = [existing as QueryValue, value]
  }
}

/**
 * Parse a query string into an object
 *
 * @param query - Query string to parse (with or without leading ? or #)
 * @param options - Parse options
 * @returns Parsed query object
 *
 * @example
 * ```ts
 * parse('foo=bar&baz=qux')
 * // => { foo: 'bar', baz: 'qux' }
 *
 * parse('?page=1&limit=10', { parseNumbers: true })
 * // => { page: 1, limit: 10 }
 *
 * parse('active=true', { parseBooleans: true })
 * // => { active: true }
 * ```
 */
export function parse(query: string, options: ParseOptions = {}): ParsedQuery {
  const opts = normalizeParseOptions(options)

  // Strip leading ? or #
  let queryStr = query
  if (queryStr.startsWith('?') || queryStr.startsWith('#')) {
    queryStr = queryStr.slice(1)
  }

  // Empty query string returns empty object
  if (!queryStr) {
    return createSafeRecord<ParsedQuery>()
  }

  if (queryStr.length > opts.maxInputLength) {
    throw new RangeError(
      `Query string length exceeds maxInputLength of ${opts.maxInputLength}`
    )
  }

  // Split query string into key-value pairs
  const pairs = splitQuery(
    queryStr,
    getPairScanLimit(opts.parameterLimit),
    getPairSeparators(opts),
    true
  )
  if (
    opts.parameterLimit !== Number.POSITIVE_INFINITY
    && pairs.length > opts.parameterLimit
  ) {
    throw new RangeError(
      `Query parameter count exceeds parameterLimit of ${opts.parameterLimit}`
    )
  }
  const result = createSafeRecord<ParsedQuery>()
  let arrayIndices: WeakMap<ParsedQuery, number> | undefined

  for (const pair of pairs) {
    if (!pair) continue // Skip empty pairs

    const [rawKey, rawValue] = splitPair(pair)

    // Parse structural syntax before decoding so encoded brackets and dots
    // remain literal key data rather than becoming path delimiters.
    let segments: string[] | undefined
    let key: string | undefined
    if (isNestedKey(rawKey, opts)) {
      const rawSegments = parseKeySegments(rawKey, opts)
      segments = opts.decode
        ? rawSegments.map((segment) => decodeValue(segment, opts.decoder))
        : rawSegments
      key = segments[0]
      if (!key || !isSafeKeyPath(segments)) continue
      arrayIndices ??= new WeakMap<ParsedQuery, number>()
    } else {
      key = opts.decode ? decodeValue(rawKey, opts.decoder) : rawKey
      if (!key || isBlockedKeySegment(key)) continue
    }

    for (const rawPart of splitRawValues(rawKey, rawValue, opts)) {
      const value = opts.decode ? decodeValue(rawPart, opts.decoder) : rawPart
      const parsedValue = parseType(value, opts)

      if (segments) {
        setNestedValue(result, segments, parsedValue, 0, opts.depth, arrayIndices)
      } else {
        setSimpleValue(result, key, parsedValue)
      }
    }
  }

  // Only nested paths create objects that need numeric-index conversion.
  return arrayIndices ? postProcessArrays(result) : result
}
