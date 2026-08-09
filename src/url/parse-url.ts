/**
 * Parse a URL with query string into components
 */

import type { ParsedQuery, ParseOptions } from '../types.js'
import { parse } from '../parse/parse.js'
import { extract } from './extract.js'

/**
 * Parsed URL result
 */
export interface ParsedUrl {
  /**
   * The URL without query string and hash
   */
  url: string

  /**
   * Parsed query string object
   */
  query: ParsedQuery

  /**
   * Original query string (without ?)
   */
  queryString: string

  /**
   * Hash fragment (with #) or empty string
   */
  hash: string
}

/**
 * Parse a URL and its query string into components
 *
 * @param url - URL to parse
 * @param options - Parse options for query string
 * @returns Parsed URL object
 *
 * @example
 * ```ts
 * parseUrl('https://example.com/path?foo=bar&baz=qux')
 * // => {
 * //   url: 'https://example.com/path',
 * //   query: { foo: 'bar', baz: 'qux' },
 * //   queryString: 'foo=bar&baz=qux',
 * //   hash: ''
 * // }
 *
 * parseUrl('https://example.com/path?foo=bar#section')
 * // => {
 * //   url: 'https://example.com/path',
 * //   query: { foo: 'bar' },
 * //   queryString: 'foo=bar',
 * //   hash: '#section'
 * // }
 *
 * parseUrl('https://example.com/path?user[name]=John', { allowDots: false })
 * // => {
 * //   url: 'https://example.com/path',
 * //   query: { user: { name: 'John' } },
 * //   queryString: 'user[name]=John',
 * //   hash: ''
 * // }
 * ```
 */
export function parseUrl(url: string, options?: ParseOptions): ParsedUrl {
  // Handle empty or invalid input
  if (!url || typeof url !== 'string') {
    return {
      url: '',
      query: {},
      queryString: '',
      hash: '',
    }
  }

  // Extract query string
  const queryString = extract(url)

  // Parse query string into object
  const query = queryString ? parse(queryString, options) : {}

  // Find query string and hash positions
  const rawQueryStart = url.indexOf('?')
  const hashStart = url.indexOf('#')
  const queryStart = rawQueryStart !== -1
    && (hashStart === -1 || rawQueryStart < hashStart)
    ? rawQueryStart
    : -1

  // Extract base URL (without query and hash)
  const baseEnd = queryStart !== -1 ? queryStart : hashStart
  const baseUrl = baseEnd === -1 ? url : url.slice(0, baseEnd)

  // Extract hash fragment
  const hash = hashStart === -1 ? '' : url.slice(hashStart)

  return {
    url: baseUrl,
    query,
    queryString,
    hash,
  }
}
