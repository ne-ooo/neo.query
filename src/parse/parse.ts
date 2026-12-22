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
 * Default parse options (frozen singleton reused when no options are passed)
 */
const DEFAULT_EMPTY_OPTIONS: ParseOptions = /* @__PURE__ */ Object.freeze({})

const DEFAULT_OPTIONS: Required<ParseOptions> = /* @__PURE__ */ Object.freeze({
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
  decoder: undefined,
}) as unknown as Required<ParseOptions>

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
  options: ParseOptions = DEFAULT_EMPTY_OPTIONS
): Required<ParseOptions> {
  if (options === DEFAULT_EMPTY_OPTIONS || options === DEFAULT_OPTIONS) {
    return DEFAULT_OPTIONS
  }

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

function processPair(
  rawKey: string,
  rawValue: string,
  result: ParsedQuery,
  opts: Required<ParseOptions>,
  hasTypeParsing: boolean,
  hasAggregateFormat: boolean,
  arrayIndices: WeakMap<ParsedQuery, number | bigint> | undefined
): WeakMap<ParsedQuery, number | bigint> | undefined {
  // Parse structural syntax before decoding so encoded brackets and dots
  // remain literal key data rather than becoming path delimiters.
  const decode = opts.decode
  const decoder = opts.decoder

  if (isNestedKey(rawKey, opts)) {
    const rawSegments = parseKeySegments(rawKey, opts)
    const segments = decode
      ? rawSegments.map((segment) => decodeValue(segment, decoder))
      : rawSegments
    const key = segments[0]
    if (!key || !isSafeKeyPath(segments)) return arrayIndices

    const indices = arrayIndices ?? new WeakMap<ParsedQuery, number | bigint>()

    if (!hasAggregateFormat) {
      const value = decode ? decodeValue(rawValue, decoder) : rawValue
      const parsedValue = hasTypeParsing ? parseType(value, opts) : value
      setNestedValue(result, segments, parsedValue, 0, opts.depth, indices)
      return indices
    }

    const parts = splitRawValues(rawKey, rawValue, opts)
    for (let i = 0; i < parts.length; i++) {
      const rawPart = parts[i]!
      const value = decode ? decodeValue(rawPart, decoder) : rawPart
      const parsedValue = hasTypeParsing ? parseType(value, opts) : value
      setNestedValue(result, segments, parsedValue, 0, opts.depth, indices)
    }
    return indices
  }

  const key = decode ? decodeValue(rawKey, decoder) : rawKey
  if (!key || isBlockedKeySegment(key)) return arrayIndices

  if (!hasAggregateFormat) {
    const value = decode ? decodeValue(rawValue, decoder) : rawValue
    const parsedValue = hasTypeParsing ? parseType(value, opts) : value
    setSimpleValue(result, key, parsedValue)
    return arrayIndices
  }

  const parts = splitRawValues(rawKey, rawValue, opts)
  for (let i = 0; i < parts.length; i++) {
    const rawPart = parts[i]!
    const value = decode ? decodeValue(rawPart, decoder) : rawPart
    const parsedValue = hasTypeParsing ? parseType(value, opts) : value
    setSimpleValue(result, key, parsedValue)
  }
  return arrayIndices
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
export function parse(
  query: string,
  options: ParseOptions = DEFAULT_EMPTY_OPTIONS
): ParsedQuery {
  const opts = normalizeParseOptions(options)

  // Strip leading ? or #
  let queryStr = query
  const firstCode = queryStr.charCodeAt(0)
  if (firstCode === 0x3f || firstCode === 0x23) { // '?' or '#'
    queryStr = queryStr.slice(1)
  }

  const queryLen = queryStr.length
  if (queryLen === 0) {
    return createSafeRecord<ParsedQuery>()
  }

  if (queryLen > opts.maxInputLength) {
    throw new RangeError(
      `Query string length exceeds maxInputLength of ${opts.maxInputLength}`
    )
  }

  const separators = getPairSeparators(opts)
  const parameterLimit = opts.parameterLimit
  const hasTypeParsing = opts.parseNumbers || opts.parseBooleans || opts.parseNulls
  const hasAggregateFormat = (
    opts.arrayFormat === 'comma'
    || opts.arrayFormat === 'separator'
    || opts.arrayFormat === 'bracket-separator'
  )

  const result = createSafeRecord<ParsedQuery>()
  let arrayIndices: WeakMap<ParsedQuery, number | bigint> | undefined

  // Single-pass scan for standard '&' separator without custom decoder side effects:
  // avoids allocating intermediate pairs[] and [rawKey, rawValue] tuple arrays.
  if (separators.length === 1 && opts.decoder === undefined) {
    // A string of length L has at most floor((L + 1) / 2) non-empty pairs.
    // Only pre-check the count when the input is long enough to possibly exceed
    // parameterLimit, ensuring early rejection before processing any pair.
    if (
      parameterLimit !== Number.POSITIVE_INFINITY
      && Math.floor((queryLen + 1) / 2) > parameterLimit
    ) {
      let count = 0
      let scanStart = 0
      while (scanStart <= queryLen) {
        const sep = queryStr.indexOf(separators, scanStart)
        const end = sep === -1 ? queryLen : sep
        if (end > scanStart) {
          count += 1
          if (count > parameterLimit) {
            throw new RangeError(
              `Query parameter count exceeds parameterLimit of ${parameterLimit}`
            )
          }
        }
        if (sep === -1) break
        scanStart = sep + 1
      }
    }

    let pairStart = 0
    let nextEq = queryStr.indexOf('=')

    while (pairStart <= queryLen) {
      const nextSep = queryStr.indexOf(separators, pairStart)
      const pairEnd = nextSep === -1 ? queryLen : nextSep

      if (pairEnd > pairStart) {
        // Advance cached '=' position monotonically so valueless queries stay O(N).
        if (nextEq !== -1 && nextEq < pairStart) {
          nextEq = queryStr.indexOf('=', pairStart)
        }

        let rawKey: string
        let rawValue: string
        if (nextEq === -1 || nextEq >= pairEnd) {
          rawKey = queryStr.slice(pairStart, pairEnd)
          rawValue = ''
        } else {
          rawKey = queryStr.slice(pairStart, nextEq)
          rawValue = queryStr.slice(nextEq + 1, pairEnd)
        }

        arrayIndices = processPair(
          rawKey,
          rawValue,
          result,
          opts,
          hasTypeParsing,
          hasAggregateFormat,
          arrayIndices
        )
      }

      if (nextSep === -1) break
      pairStart = nextSep + 1
    }

    return arrayIndices ? postProcessArrays(result) : result
  }

  // Fallback path for multi-char separators or custom decoders (preserves exact
  // pre-validation of parameterLimit before invoking any custom decoder).
  const pairs = splitQuery(
    queryStr,
    getPairScanLimit(parameterLimit),
    separators,
    true
  )
  if (
    parameterLimit !== Number.POSITIVE_INFINITY
    && pairs.length > parameterLimit
  ) {
    throw new RangeError(
      `Query parameter count exceeds parameterLimit of ${parameterLimit}`
    )
  }

  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i]!
    if (!pair) continue

    const [rawKey, rawValue] = splitPair(pair)
    arrayIndices = processPair(
      rawKey,
      rawValue,
      result,
      opts,
      hasTypeParsing,
      hasAggregateFormat,
      arrayIndices
    )
  }

  // Only nested paths create objects that need numeric-index conversion.
  return arrayIndices ? postProcessArrays(result) : result
}
