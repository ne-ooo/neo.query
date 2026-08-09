import { describe, expect, it } from 'vitest'
import { parse } from '../../../src/parse/parse.js'
import { stringify } from '../../../src/stringify/stringify.js'

describe('parse - Array Formats', () => {
  it('should parse comma-separated arrays without splitting encoded commas', () => {
    expect(parse('items=a%2Cb,c', { arrayFormat: 'comma' })).toEqual({
      items: ['a,b', 'c'],
    })
  })

  it('should parse custom separators', () => {
    expect(
      parse('items=a|b|c', {
        arrayFormat: 'separator',
        arraySeparator: '|',
      })
    ).toEqual({ items: ['a', 'b', 'c'] })
  })

  it('should round-trip unreserved separators inside array values', () => {
    const options = {
      arrayFormat: 'separator' as const,
      arraySeparator: '-',
    }
    const original = { items: ['a-b', 'c'] }

    expect(parse(stringify(original, options), options)).toEqual(original)
  })

  it('should round-trip semicolon separators without treating them as pairs', () => {
    const options = {
      arrayFormat: 'separator' as const,
      arraySeparator: ';',
    }
    const query = stringify({ items: ['a', 'b', 'c'] }, options)

    expect(query).toBe('items=a;b;c')
    expect(parse(query, options)).toEqual({ items: ['a', 'b', 'c'] })
  })

  it('should parse bracket-separator arrays', () => {
    expect(
      parse('items[]=a|b|c', {
        arrayFormat: 'bracket-separator',
        arraySeparator: '|',
      })
    ).toEqual({ items: ['a', 'b', 'c'] })
  })

  it('should parse separated nested values and apply type parsing per item', () => {
    expect(
      parse('user[ids]=1,2,3', {
        arrayFormat: 'comma',
        parseNumbers: true,
      })
    ).toEqual({ user: { ids: [1, 2, 3] } })
  })

  it('should reject ambiguous separators', () => {
    expect(() => parse('items=a', {
      arrayFormat: 'separator',
      arraySeparator: '',
    })).toThrow(RangeError)
    expect(() => parse('items=a&b', {
      arrayFormat: 'separator',
      arraySeparator: '&',
    })).toThrow(RangeError)
    expect(() => parse('items=a%b', {
      arrayFormat: 'separator',
      arraySeparator: '%',
    })).toThrow(RangeError)
  })
})
