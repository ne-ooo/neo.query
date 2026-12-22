/**
 * Main stringify function for objects to query strings
 */

import type { StringifiableQuery, StringifyOptions, QueryValue } from '../types.js'
import { defaultEncoder, encodeKey, encodeValue } from './encoder.js'

type NormalizedStringifyOptions = Readonly<Required<Omit<StringifyOptions, 'encoder'>>> & {
  readonly encoder: StringifyOptions['encoder']
}

/**
 * Frozen default stringify options reused when no options object is passed.
 */
const DEFAULT_EMPTY_OPTIONS: StringifyOptions = /* @__PURE__ */ Object.freeze({})

const DEFAULT_OPTIONS: NormalizedStringifyOptions = /* @__PURE__ */ Object.freeze({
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
  encoder: undefined,
})

const MAX_STRINGIFY_DEPTH = 100

interface AggregateEncodingContext {
  encodedSeparator: string | undefined
}

function validateStringifyOptions(options: NormalizedStringifyOptions): void {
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

function normalizeStringifyOptions(
  options: StringifyOptions
): NormalizedStringifyOptions {
  if (options === DEFAULT_EMPTY_OPTIONS) {
    return DEFAULT_OPTIONS
  }

  const normalized: NormalizedStringifyOptions = {
    ...DEFAULT_OPTIONS,
    ...options,
    encoder: options.encoder,
  }

  validateStringifyOptions(normalized)
  return normalized
}

/**
 * Convert a value to string for stringification
 */
function valueToString(value: QueryValue): string {
  if (typeof value === 'string') return value
  if (value === null) return 'null'
  if (value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}

function encodePathSegment(
  segment: string,
  options: NormalizedStringifyOptions
): string {
  if (!options.encode) return segment

  const encoded = encodeKey(segment, options.strict, options.encoder)
  if (!options.allowDots) return encoded
  if (typeof encoded === 'string') {
    return encoded.includes('.') ? encoded.replace(/\./g, '%2E') : encoded
  }
  return (encoded as string).replace(/\./g, '%2E')
}

function encodePrimitive(
  value: QueryValue,
  options: NormalizedStringifyOptions
): string {
  if (!options.encode) return valueToString(value)
  if (!options.encoder) {
    if (typeof value === 'boolean') return value ? 'true' : 'false'
    if (value === null) return 'null'
    if (value === undefined) return ''
  }
  const stringValue = valueToString(value)
  return encodeValue(stringValue, options.strict, options.encoder)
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
  options: NormalizedStringifyOptions
): string {
  const stringValue = valueToString(value)
  if (!options.encode) return stringValue

  if (typeof separator !== 'string' || options.encoder !== undefined) {
    if (!stringValue.includes(separator)) {
      return encodeValue(stringValue, options.strict, options.encoder)
    }
    aggregateContext.encodedSeparator ??= fullyEncode(separator)
    return stringValue
      .split(separator)
      .map((part) => encodeValue(part, options.strict, options.encoder))
      .join(aggregateContext.encodedSeparator)
  }

  const firstSep = stringValue.indexOf(separator)
  if (firstSep === -1) {
    return encodeValue(stringValue, options.strict, options.encoder)
  }

  aggregateContext.encodedSeparator ??= fullyEncode(separator)
  const encSep = aggregateContext.encodedSeparator
  const sepLen = separator.length
  const strict = options.strict
  const encoder = options.encoder

  let result = encodeValue(stringValue.slice(0, firstSep), strict, encoder)
  let start = firstSep + sepLen
  let nextSep = stringValue.indexOf(separator, start)
  while (nextSep !== -1) {
    result += encSep + encodeValue(stringValue.slice(start, nextSep), strict, encoder)
    start = nextSep + sepLen
    nextSep = stringValue.indexOf(separator, start)
  }
  return result + encSep + encodeValue(stringValue.slice(start), strict, encoder)
}

/**
 * Sort object keys (in-place on the fresh array returned by Object.keys)
 */
function getSortedKeys(
  obj: StringifiableQuery,
  sort: boolean | ((a: string, b: string) => number)
): string[] {
  const keys = Object.keys(obj)
  const len = keys.length

  if (len <= 1) {
    return keys
  }

  if (typeof sort === 'function') {
    return keys.sort(sort)
  }

  if (sort === true) {
    if (len === 2) {
      if (keys[0]! > keys[1]!) {
        const tmp = keys[0]!
        keys[0] = keys[1]!
        keys[1] = tmp
      }
      return keys
    }
    if (len === 3) {
      let a = keys[0]!
      let b = keys[1]!
      let c = keys[2]!
      if (a > b) { const t = a; a = b; b = t }
      if (b > c) {
        const t = b; b = c; c = t
        if (a > b) { const t2 = a; a = b; b = t2 }
      }
      keys[0] = a
      keys[1] = b
      keys[2] = c
      return keys
    }
    return keys.sort()
  }

  return keys
}

function checkCircular(
  container: object,
  root: object,
  ancestors: object[] | undefined
): void {
  if (container === root) {
    throw new TypeError('Cannot stringify a circular structure')
  }
  if (ancestors !== undefined && ancestors.includes(container)) {
    throw new TypeError('Cannot stringify a circular structure')
  }
}

/**
 * Stringify a simple or nested object to query string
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
  options: StringifyOptions = DEFAULT_EMPTY_OPTIONS
): string {
  const opts = normalizeStringifyOptions(options)

  if (
    obj === null
    || (typeof obj !== 'object'
      && typeof obj !== 'function'
      && !(typeof obj === 'symbol' && Symbol.keyFor(obj) === undefined))
  ) {
    throw new TypeError('Cannot stringify a non-object value')
  }

  const keys = getSortedKeys(obj, opts.sort)
  const keyCount = keys.length
  if (keyCount === 0) {
    return ''
  }

  const skipNull = opts.skipNull
  const skipUndefined = opts.skipUndefined
  const skipEmptyString = opts.skipEmptyString

  // Fast path for small objects: accumulate directly into a string without
  // allocating a parts[] array until a nested container is encountered.
  let parts: string[] | undefined
  let directOut = ''
  const useDirect = keyCount <= 16
  if (!useDirect) {
    parts = []
  }

  for (let i = 0; i < keyCount; i++) {
    const key = keys[i]!
    const value = obj[key]

    if (value === undefined) {
      if (skipUndefined) continue
    } else if (value === null) {
      if (skipNull) continue
    } else if (value === '') {
      if (skipEmptyString) continue
    }

    const encodedKey = encodePathSegment(key, opts)

    if (typeof value === 'object' && value !== null) {
      if (parts === undefined) {
        parts = directOut ? [directOut] : []
      }
      if (Array.isArray(value)) {
        stringifyArrayInto(parts, encodedKey, value, opts, obj, undefined, 1)
      } else {
        stringifyNestedInto(
          parts,
          encodedKey,
          value as StringifiableQuery,
          opts,
          obj,
          undefined,
          1
        )
      }
      continue
    }

    const encodedValue = encodePrimitive(value as QueryValue, opts)
    if (parts === undefined) {
      directOut = directOut
        ? `${directOut}&${encodedKey}=${encodedValue}`
        : `${encodedKey}=${encodedValue}`
    } else {
      parts.push(`${encodedKey}=${encodedValue}`)
    }
  }

  return parts === undefined ? directOut : parts.join('&')
}

/**
 * Stringify an array directly into `parts`
 */
function stringifyArrayInto(
  parts: string[],
  key: string,
  array: unknown[],
  options: NormalizedStringifyOptions,
  root: object,
  ancestors: object[] | undefined,
  depth: number
): void {
  if (depth > options.maxDepth) {
    throw new RangeError(`Stringify depth exceeds maxDepth of ${options.maxDepth}`)
  }
  checkCircular(array, root, ancestors)

  const skipNull = options.skipNull
  const skipUndefined = options.skipUndefined
  const skipEmptyString = options.skipEmptyString
  const arrayFormat = options.arrayFormat
  const aggregateFormat = (
    arrayFormat === 'comma'
    || arrayFormat === 'separator'
    || arrayFormat === 'bracket-separator'
  )

  let nextAncestors: object[] | undefined

  try {
    if (aggregateFormat) {
      const aggregateSeparator = arrayFormat === 'comma'
        ? ','
        : options.arraySeparator
      const aggregateContext: AggregateEncodingContext = {
        encodedSeparator: undefined,
      }
      const aggregateValues: string[] = []

      for (let i = 0; i < array.length; i++) {
        const item = array[i]

        if (item === undefined) {
          if (skipUndefined) continue
        } else if (item === null) {
          if (skipNull) continue
        } else if (item === '') {
          if (skipEmptyString) continue
        }

        if (typeof item === 'object' && item !== null) {
          const indexedKey = `${key}[${i}]`
          if (nextAncestors === undefined) {
            nextAncestors = ancestors ?? []
            nextAncestors.push(array)
          }
          if (Array.isArray(item)) {
            stringifyArrayInto(parts, indexedKey, item, options, root, nextAncestors, depth + 1)
          } else {
            stringifyNestedInto(
              parts,
              indexedKey,
              item as StringifiableQuery,
              options,
              root,
              nextAncestors,
              depth + 1
            )
          }
          continue
        }

        aggregateValues.push(
          encodeAggregatePrimitive(
            item as QueryValue,
            aggregateSeparator,
            aggregateContext,
            options
          )
        )
      }

      if (aggregateValues.length > 0) {
        const aggregateKey = arrayFormat === 'bracket-separator'
          ? `${key}[]`
          : key
        parts.push(`${aggregateKey}=${aggregateValues.join(aggregateSeparator)}`)
      }
      return
    }

    // Non-aggregate formats: hoist string prefix lazily on first emitted primitive.
    const isIndex = arrayFormat === 'index'
    const isRepeat = arrayFormat === 'repeat'
    let fixedPrefix: string | undefined

    for (let i = 0; i < array.length; i++) {
      const item = array[i]

      if (item === undefined) {
        if (skipUndefined) continue
      } else if (item === null) {
        if (skipNull) continue
      } else if (item === '') {
        if (skipEmptyString) continue
      }

      if (typeof item === 'object' && item !== null) {
        const indexedKey = `${key}[${i}]`
        if (nextAncestors === undefined) {
          nextAncestors = ancestors ?? []
          nextAncestors.push(array)
        }
        if (Array.isArray(item)) {
          stringifyArrayInto(parts, indexedKey, item, options, root, nextAncestors, depth + 1)
        } else {
          stringifyNestedInto(
            parts,
            indexedKey,
            item as StringifiableQuery,
            options,
            root,
            nextAncestors,
            depth + 1
          )
        }
        continue
      }

      const encodedValue = encodePrimitive(item as QueryValue, options)
      if (isIndex) {
        parts.push(`${key}[${i}]=${encodedValue}`)
      } else if (typeof key === 'string') {
        fixedPrefix ??= isRepeat ? `${key}=` : `${key}[]=`
        parts.push(`${fixedPrefix}${encodedValue}`)
      } else {
        parts.push(isRepeat ? `${key}=${encodedValue}` : `${key}[]=${encodedValue}`)
      }
    }
  } finally {
    if (nextAncestors !== undefined) {
      nextAncestors.pop()
    }
  }
}

/**
 * Stringify a nested object directly into `parts`
 */
function stringifyNestedInto(
  parts: string[],
  prefix: string,
  obj: StringifiableQuery,
  options: NormalizedStringifyOptions,
  root: object,
  ancestors: object[] | undefined,
  depth: number
): void {
  if (depth > options.maxDepth) {
    throw new RangeError(`Stringify depth exceeds maxDepth of ${options.maxDepth}`)
  }
  checkCircular(obj, root, ancestors)

  const keys = getSortedKeys(obj, options.sort)
  const keyCount = keys.length
  if (keyCount === 0) return

  const skipNull = options.skipNull
  const skipUndefined = options.skipUndefined
  const skipEmptyString = options.skipEmptyString
  const allowDots = options.allowDots

  let nextAncestors: object[] | undefined

  try {
    for (let i = 0; i < keyCount; i++) {
      const key = keys[i]!
      const value = obj[key]

      if (value === undefined) {
        if (skipUndefined) continue
      } else if (value === null) {
        if (skipNull) continue
      } else if (value === '') {
        if (skipEmptyString) continue
      }

      const encodedSegment = encodePathSegment(key, options)
      const encodedNestedKey = allowDots
        ? `${prefix}.${encodedSegment}`
        : `${prefix}[${encodedSegment}]`

      if (typeof value === 'object' && value !== null) {
        if (nextAncestors === undefined) {
          nextAncestors = ancestors ?? []
          nextAncestors.push(obj)
        }
        if (Array.isArray(value)) {
          stringifyArrayInto(parts, encodedNestedKey, value, options, root, nextAncestors, depth + 1)
        } else {
          stringifyNestedInto(
            parts,
            encodedNestedKey,
            value as StringifiableQuery,
            options,
            root,
            nextAncestors,
            depth + 1
          )
        }
        continue
      }

      const encodedValue = encodePrimitive(value as QueryValue, options)
      parts.push(`${encodedNestedKey}=${encodedValue}`)
    }
  } finally {
    if (nextAncestors !== undefined) {
      nextAncestors.pop()
    }
  }
}
