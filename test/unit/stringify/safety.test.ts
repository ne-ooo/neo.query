import { describe, expect, it } from 'vitest'
import { stringify } from '../../../src/stringify/stringify.js'

describe('stringify - Safety', () => {
  it('should replace lone UTF-16 surrogates before encoding', () => {
    expect(stringify({ value: '\uD800' })).toBe('value=%EF%BF%BD')
    expect(stringify({ value: '\uDC00' }, { strict: false })).toBe(
      'value=%EF%BF%BD'
    )
  })

  it('should preserve valid surrogate pairs', () => {
    expect(stringify({ value: '😀' })).toBe('value=%F0%9F%98%80')
  })

  it('should reject circular objects and arrays', () => {
    const object: Record<string, unknown> = {}
    object.self = object

    const array: unknown[] = []
    array.push(array)

    expect(() => stringify(object as never)).toThrow(TypeError)
    expect(() => stringify({ array } as never)).toThrow(TypeError)
  })

  it('should allow shared non-circular objects', () => {
    const shared = { value: 'ok' }

    expect(stringify({ first: shared, second: shared })).toBe(
      'first[value]=ok&second[value]=ok'
    )
  })

  it('should enforce and validate maximum depth', () => {
    expect(() => stringify({ nested: { value: 'x' } }, { maxDepth: 0 })).toThrow(
      RangeError
    )
    expect(
      stringify({ nested: { value: 'x' } }, { maxDepth: 1 })
    ).toBe('nested[value]=x')
    expect(() => stringify({ value: 'x' }, { maxDepth: -1 })).toThrow(RangeError)
    expect(() => stringify({ value: 'x' }, { maxDepth: 101 })).toThrow(
      'maxDepth must be an integer between 0 and 100'
    )
    expect(() => stringify({ value: 'x' }, { maxDepth: Infinity })).toThrow(
      'maxDepth must be an integer between 0 and 100'
    )
  })
})
