/**
 * Split query string into key-value pairs
 */

/**
 * Split a query string by configured separator characters
 *
 * @param query - Query string to split
 * @param limit - Maximum number of pairs to return
 * @param separators - Characters that separate query pairs
 * @returns Array of key-value pair strings
 *
 * @example
 * ```ts
 * splitQuery('foo=bar&baz=qux') // => ['foo=bar', 'baz=qux']
 * splitQuery('foo=bar;baz=qux', Infinity, '&;')
 * // => ['foo=bar', 'baz=qux']
 * ```
 */
export function splitQuery(
  query: string,
  limit = Number.POSITIVE_INFINITY,
  separators = '&',
  omitEmpty = false
): string[] {
  if (
    limit !== Number.POSITIVE_INFINITY
    && (!Number.isSafeInteger(limit) || limit < 0)
  ) {
    throw new RangeError('limit must be a non-negative safe integer or Infinity')
  }

  if (!query || limit <= 0) return []

  const pairs: string[] = []
  let pairStart = 0

  // Native search skips whole value spans without a JavaScript loop per character.
  // Keep the bounded scan: split() would allocate every pair before applying limits.
  if (separators.length === 1) {
    let index = query.indexOf(separators)
    while (index !== -1) {
      const pair = query.slice(pairStart, index)
      if (!omitEmpty || pair) {
        pairs.push(pair)
        if (pairs.length >= limit) return pairs
      }
      pairStart = index + 1
      index = query.indexOf(separators, pairStart)
    }

    const pair = query.slice(pairStart)
    if (!omitEmpty || pair) pairs.push(pair)
    return pairs
  }

  // Scan once so the parser never allocates entries beyond its parameter limit.
  for (let index = 0; index < query.length; index++) {
    const char = query[index]
    if (!char || !separators.includes(char)) continue

    const pair = query.slice(pairStart, index)
    if (!omitEmpty || pair) {
      pairs.push(pair)
      if (pairs.length >= limit) return pairs
    }
    pairStart = index + 1
  }

  if (pairs.length < limit) {
    const pair = query.slice(pairStart)
    if (!omitEmpty || pair) pairs.push(pair)
  }

  return pairs
}

/**
 * Split key-value pair string
 *
 * @param pair - Key-value pair string
 * @returns [key, value] tuple
 *
 * @example
 * ```ts
 * splitPair('foo=bar') // => ['foo', 'bar']
 * splitPair('foo') // => ['foo', '']
 * splitPair('foo=bar=baz') // => ['foo', 'bar=baz']
 * ```
 */
export function splitPair(pair: string): [string, string] {
  const index = pair.indexOf('=')

  if (index === -1) {
    // No = sign, treat entire string as key with empty value
    return [pair, '']
  }

  // Split at first = sign
  const key = pair.slice(0, index)
  const value = pair.slice(index + 1)

  return [key, value]
}
