/**
 * URI encoding utilities
 */

function toWellFormedString(value: string): string {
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

function repairMalformedSurrogates(value: string, start: number): string {
  let result = value.slice(0, start)

  for (let index = start; index < value.length; index++) {
    const code = value.charCodeAt(index)

    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = value.charCodeAt(index + 1)
      if (next >= 0xDC00 && next <= 0xDFFF) {
        result += value[index]!
        result += value[index + 1]!
        index++
      } else {
        result += '\uFFFD'
      }
    } else if (code >= 0xDC00 && code <= 0xDFFF) {
      result += '\uFFFD'
    } else {
      result += value[index]!
    }
  }

  return result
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
  return encodeURIComponent(toWellFormedString(str))
    .replace(/[!'()*]/g, (char) => {
      // Encode additional characters for strict RFC 3986 compliance
      return `%${char.charCodeAt(0).toString(16).toUpperCase()}`
    })
}

/**
 * Default URI encoder using encodeURIComponent
 *
 * @param str - String to encode
 * @returns Encoded string
 */
export function defaultEncoder(str: string): string {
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
