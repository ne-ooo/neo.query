/**
 * Convert URLSearchParams to query object
 */

import type { ParsedQuery, ParseOptions } from '../types.js'
import { parse } from '../parse/parse.js'

function getArraySeparator(key: string, options?: ParseOptions): string | undefined {
  switch (options?.arrayFormat) {
    case 'comma':
      return ','
    case 'separator':
      return options.arraySeparator ?? ','
    case 'bracket-separator':
      return key.endsWith('[]') ? options.arraySeparator ?? ',' : undefined
    default:
      return undefined
  }
}

function encodeSearchParamValue(
  key: string,
  value: string,
  options?: ParseOptions
): string {
  const encoded = encodeURIComponent(value)
  const separator = getArraySeparator(key, options)
  if (!separator) return encoded

  const encodedSeparator = encodeURIComponent(separator)
  return encoded.split(encodedSeparator).join(separator)
}

/**
 * Convert URLSearchParams to a query object
 *
 * Extracts the query string from URLSearchParams and uses parse
 * to handle nested objects, arrays, and type parsing.
 *
 * @param params - URLSearchParams instance to convert
 * @param options - Parse options
 * @returns Parsed query object
 *
 * @example
 * ```ts
 * const params = new URLSearchParams('foo=bar&baz=qux')
 * fromSearchParams(params)
 * // => { foo: 'bar', baz: 'qux' }
 *
 * const params = new URLSearchParams('user[name]=John&user[age]=30')
 * fromSearchParams(params)
 * // => { user: { name: 'John', age: '30' } }
 *
 * const params = new URLSearchParams('count=5&active=true')
 * fromSearchParams(params, { parseNumbers: true, parseBooleans: true })
 * // => { count: 5, active: true }
 *
 * const params = new URLSearchParams('items[]=a&items[]=b&items[]=c')
 * fromSearchParams(params)
 * // => { items: ['a', 'b', 'c'] }
 * ```
 */
export function fromSearchParams(
  params: URLSearchParams,
  options?: ParseOptions
): ParsedQuery {
  // Handle empty or invalid input
  if (!params || !(params instanceof URLSearchParams)) {
    return {}
  }

  // Rebuild the query while preserving bracket/dot syntax in decoded keys.
  // URLSearchParams.toString() percent-encodes brackets, which would make a
  // structural key indistinguishable from a literal encoded bracket key.
  const pairs: string[] = []
  params.forEach((value, key) => {
    const encodedKey = encodeURIComponent(key)
      .replace(/%5B/gi, '[')
      .replace(/%5D/gi, ']')
    pairs.push(`${encodedKey}=${encodeSearchParamValue(key, value, options)}`)
  })
  const queryString = pairs.join('&')

  // Parse the query string
  return parse(queryString, options)
}
