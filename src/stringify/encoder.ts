/**
 * URI encoding utilities
 */

/**
 * Unreserved ASCII tables for RFC 3986 strict encoding and `encodeURIComponent`.
 *
 * TypedArray out-of-bounds reads (`code >= 128`) return `undefined`, which
 * coerces to `0` under bitwise `&` without walking `Object.prototype`.
 */
const UNRESERVED_STRICT = /* @__PURE__ */ (() => {
  const table = new Uint8Array(128)
  for (let c = 0x30; c <= 0x39; c++) table[c] = 1 // 0-9
  for (let c = 0x41; c <= 0x5a; c++) table[c] = 1 // A-Z
  for (let c = 0x61; c <= 0x7a; c++) table[c] = 1 // a-z
  table[0x2d] = 1 // -
  table[0x2e] = 1 // .
  table[0x5f] = 1 // _
  table[0x7e] = 1 // ~
  return table
})()

const UNRESERVED_DEFAULT = /* @__PURE__ */ (() => {
  const table = new Uint8Array(UNRESERVED_STRICT)
  table[0x21] = 1 // !
  table[0x27] = 1 // '
  table[0x28] = 1 // (
  table[0x29] = 1 // )
  table[0x2a] = 1 // *
  return table
})()

const nativeToWellFormed = (
  String.prototype as { toWellFormed?: (this: string) => string }
).toWellFormed

function isAllSafe(str: string, table: Uint8Array): boolean {
  const len = str.length
  let i = 0
  const limit = len - 3
  for (; i < limit; i += 4) {
    if (
      (table[str.charCodeAt(i)]! &
        table[str.charCodeAt(i + 1)]! &
        table[str.charCodeAt(i + 2)]! &
        table[str.charCodeAt(i + 3)]!) === 0
    ) {
      return false
    }
  }
  for (; i < len; i++) {
    if (table[str.charCodeAt(i)] !== 1) {
      return false
    }
  }
  return true
}

function hasStrictExtraChars(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i)
    if (
      code === 0x21 || // !
      code === 0x27 || // '
      code === 0x28 || // (
      code === 0x29 || // )
      code === 0x2a // *
    ) {
      return true
    }
  }
  return false
}

function encodeStrictExtraChar(char: string): string {
  switch (char) {
    case '!':
      return '%21'
    case "'":
      return '%27'
    case '(':
      return '%28'
    case ')':
      return '%29'
    default:
      return '%2A'
  }
}

/** @internal Exported for testing the Node 18 fallback path on newer runtimes. */
export function toWellFormedFallback(value: string): string {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)

    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = value.charCodeAt(index + 1)
      if (next >= 0xDC00 && next <= 0xDFFF) {
        index++
        continue
      }

      return repairMalformedSurrogates(value, index)
    }

    if (code >= 0xDC00 && code <= 0xDFFF) {
      return repairMalformedSurrogates(value, index)
    }
  }

  return value
}

function toWellFormedString(value: string): string {
  if (typeof value === 'string' && nativeToWellFormed !== undefined) {
    return nativeToWellFormed.call(value)
  }

  return toWellFormedFallback(value)
}

function repairMalformedSurrogates(value: string, start: number): string {
  let result = ''
  let chunkStart = 0

  for (let index = start; index < value.length; index++) {
    const code = value.charCodeAt(index)

    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = value.charCodeAt(index + 1)
      if (next >= 0xDC00 && next <= 0xDFFF) {
        index++
      } else {
        result += value.slice(chunkStart, index) + '\uFFFD'
        chunkStart = index + 1
      }
    } else if (code >= 0xDC00 && code <= 0xDFFF) {
      result += value.slice(chunkStart, index) + '\uFFFD'
      chunkStart = index + 1
    }
  }

  return chunkStart < value.length ? result + value.slice(chunkStart) : result
}

/**
 * Default strict URI encoder (RFC 3986 compliant)
 *
 * Encodes all characters except unreserved: A-Z a-z 0-9 - _ . ~
 *
 * @param str - String to encode
 * @returns Encoded string
 *
 * @example
 * ```ts
 * strictEncoder('hello world')  // => 'hello%20world'
 * strictEncoder('foo+bar')      // => 'foo%2Bbar'
 * strictEncoder('a/b')          // => 'a%2Fb'
 * ```
 */
export function strictEncoder(str: string): string {
  if (typeof str === 'string' && isAllSafe(str, UNRESERVED_STRICT)) {
    return str
  }

  const encoded = encodeURIComponent(toWellFormedString(str))
  if (typeof str === 'string' && !hasStrictExtraChars(str)) {
    return encoded
  }

  return encoded.replace(/[!'()*]/g, encodeStrictExtraChar)
}

/**
 * Default URI encoder using encodeURIComponent
 *
 * @param str - String to encode
 * @returns Encoded string
 */
export function defaultEncoder(str: string): string {
  if (typeof str === 'string' && isAllSafe(str, UNRESERVED_DEFAULT)) {
    return str
  }

  return encodeURIComponent(toWellFormedString(str))
}

/**
 * Encode a query string value
 *
 * @param value - Value to encode
 * @param strict - Use strict RFC 3986 encoding
 * @param encoder - Custom encoder function
 * @returns Encoded value
 */
export function encodeValue(
  value: string,
  strict: boolean,
  encoder?: (value: string, defaultEncoder: (str: string) => string) => string
): string {
  if (encoder) {
    return encoder(value, defaultEncoder)
  }

  if (strict) {
    return strictEncoder(value)
  }

  return defaultEncoder(value)
}

/**
 * Encode a query string key
 *
 * Same as encodeValue but for keys
 *
 * @param key - Key to encode
 * @param strict - Use strict RFC 3986 encoding
 * @param encoder - Custom encoder function
 * @returns Encoded key
 */
export function encodeKey(
  key: string,
  strict: boolean,
  encoder?: (value: string, defaultEncoder: (str: string) => string) => string
): string {
  return encodeValue(key, strict, encoder)
}
