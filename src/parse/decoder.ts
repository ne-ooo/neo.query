/**
 * URI decoding utilities
 */

/**
 * Default URI decoder using decodeURIComponent
 *
 * @param str - String to decode
 * @returns Decoded string
 */
export function defaultDecoder(str: string): string {
  // Query strings use application/x-www-form-urlencoded semantics where
  // literal plus signs represent spaces. Encoded plus signs (%2B) remain +.
  const normalized = str.includes('+') ? str.replace(/\+/g, ' ') : str
  if (!normalized.includes('%')) return normalized

  try {
    return decodeURIComponent(normalized)
  } catch {
    // Preserve malformed percent sequences while retaining form-style spaces.
    return normalized
  }
}

/**
 * Decode a query string value
 *
 * @param value - Value to decode
 * @param decoder - Custom decoder function
 * @returns Decoded value
 */
export function decodeValue(
  value: string,
  decoder?: (value: string, defaultDecoder: (str: string) => string) => string
): string {
  if (decoder) {
    return decoder(value, defaultDecoder)
  }
  return defaultDecoder(value)
}
