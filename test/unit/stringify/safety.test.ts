import { describe, expect, it } from 'vitest'
import { stringify } from '../../../src/stringify/stringify.js'
import {
  defaultEncoder,
  strictEncoder,
  toWellFormedFallback,
} from '../../../src/stringify/encoder.js'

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

  it('should reject deep circular references in nested objects and arrays', () => {
    const innerObj: Record<string, unknown> = {}
    innerObj.loop = innerObj
    expect(() => stringify({ outer: innerObj } as never)).toThrow(TypeError)

    const innerArr: unknown[] = []
    innerArr.push(innerArr)
    expect(() => stringify({ outer: { list: innerArr } } as never)).toThrow(TypeError)
    expect(() => stringify({ list: [innerArr] } as never)).toThrow(TypeError)
    expect(() =>
      stringify({ list: [innerArr] } as never, { arrayFormat: 'comma' })
    ).toThrow(TypeError)
  })

  it('should encode all strict RFC 3986 extra characters and repair surrogates via JS fallback', () => {
    expect(strictEncoder("a!b'c(d)e*f")).toBe('a%21b%27c%28d%29e%2Af')
    expect(defaultEncoder("a!b'c(d)e*f")).toBe("a!b'c(d)e*f")
    expect(strictEncoder('abc123-_.~')).toBe('abc123-_.~')
    expect(defaultEncoder('你好🚀')).toBe('%E4%BD%A0%E5%A5%BD%F0%9F%9A%80')

    expect(toWellFormedFallback('plain-ascii')).toBe('plain-ascii')
    expect(toWellFormedFallback('a😀b')).toBe('a😀b')
    expect(toWellFormedFallback('a\uD800b')).toBe('a\uFFFDb')
    expect(toWellFormedFallback('a\uD800')).toBe('a\uFFFD')
    expect(toWellFormedFallback('a\uDC00b')).toBe('a\uFFFDb')
    expect(toWellFormedFallback('\uD800😀\uDC00')).toBe('\uFFFD😀\uFFFD')
  })

  it('should sort 2-key and 3-key objects in all permutations and preserve stringify.length', () => {
    expect(stringify.length).toBe(1)
    expect(stringify({ b: '2', a: '1' })).toBe('a=1&b=2')
    expect(stringify({ a: '1', b: '2' })).toBe('a=1&b=2')

    const perms: Array<[string, string, string]> = [
      ['a', 'b', 'c'],
      ['a', 'c', 'b'],
      ['b', 'a', 'c'],
      ['b', 'c', 'a'],
      ['c', 'a', 'b'],
      ['c', 'b', 'a'],
    ]
    for (const [k1, k2, k3] of perms) {
      expect(stringify({ [k1]: '1', [k2]: '2', [k3]: '3' })).toBe(
        `a=${k1 === 'a' ? '1' : k2 === 'a' ? '2' : '3'}&b=${k1 === 'b' ? '1' : k2 === 'b' ? '2' : '3'}&c=${k1 === 'c' ? '1' : k2 === 'c' ? '2' : '3'}`
      )
    }
  })

  it('should handle multi-separator aggregate values, empty strings, and skip options across nested structures', () => {
    expect(
      stringify({ items: ['a,b,c', 'd', '', null, undefined] }, {
        arrayFormat: 'comma',
        skipEmptyString: true,
      })
    ).toBe('items=a%2Cb%2Cc,d')

    expect(
      stringify({ items: ['a,b,c'] }, { arrayFormat: 'comma', encode: false })
    ).toBe('items=a,b,c')

    expect(
      stringify(
        {
          empty: '',
          nested: { empty: '', nil: null, undef: undefined, ok: true },
          list: ['', null, undefined, 'x'],
        },
        { skipEmptyString: true, skipNull: true, skipUndefined: true }
      )
    ).toBe('list[]=x&nested[ok]=true')

    expect(
      stringify(
        {
          a: null,
          b: undefined,
          nested: { nil: null, undef: undefined, 'a.b': '1' },
          list: [null, undefined, 'x'],
        },
        { skipNull: false, skipUndefined: false, allowDots: true }
      )
    ).toBe('a=null&b=&list[]=null&list[]=&list[]=x&nested.a%2Eb=1&nested.nil=null&nested.undef=')
  })

  it('should preserve own-enumerable option spread, non-function sort, live array mutation, >16 keys, and array maxDepth', () => {
    // Inherited properties must not override defaults
    const inherited = Object.create({ encode: false, sort: false }) as Record<string, unknown>
    expect(stringify({ b: 'a&b', a: '1' }, inherited)).toBe('a=1&b=a%26b')
    expect(() => stringify({ a: '1' }, { maxDepth: undefined as unknown as number })).toThrow(RangeError)
    expect(() =>
      stringify({ a: ['1'] }, { arrayFormat: 'separator', arraySeparator: undefined as unknown as string })
    ).toThrow(RangeError)

    // Non-function truthy/falsy sort falls back to unsorted (matches HEAD)
    expect(stringify({ b: '2', a: '1' }, { sort: 1 as unknown as boolean })).toBe('b=2&a=1')
    expect(stringify({ b: '2', a: '1' }, { sort: 'asc' as unknown as boolean })).toBe('b=2&a=1')

    // >16 flat keys path and empty key/value edge case
    const seventeen: Record<string, string> = {}
    for (let i = 0; i < 17; i++) seventeen[`k${String(i).padStart(2, '0')}`] = `v${i}`
    const str17 = stringify(seventeen)
    expect(str17.startsWith('k00=v0&k01=v1&')).toBe(true)
    expect(str17.endsWith('&k16=v16')).toBe(true)
    expect(stringify({ '': '' })).toBe('=')

    // Array maxDepth enforcement & nested objects/arrays inside comma arrays
    expect(() => stringify({ items: ['a'] }, { maxDepth: 0 })).toThrow(RangeError)
    expect(
      stringify({ items: [{ a: '1' }, ['x', 'y'], 'z'] }, { arrayFormat: 'comma' })
    ).toBe('items[0][a]=1&items[1]=x,y&items=z')

    // Custom encoder mutating array during iteration observes live array.length
    const mutBracket = ['a', 'b']
    expect(
      stringify(
        { items: mutBracket },
        {
          encoder: (val, def) => {
            if (val === 'a') mutBracket.push('c')
            return def(val)
          },
        }
      )
    ).toBe('items[]=a&items[]=b&items[]=c')

    const mutComma = ['a', 'b']
    expect(
      stringify(
        { items: mutComma },
        {
          arrayFormat: 'comma',
          encoder: (val, def) => {
            if (val === 'a') mutComma.push('c')
            return def(val)
          },
        }
      )
    ).toBe('items=a,b,c')

    // Reject non-object root inputs while accepting callable objects & non-registered symbols (matches HEAD WeakSet semantics)
    expect(() => stringify('abc' as never)).toThrow(TypeError)
    expect(() => stringify(42 as never)).toThrow(TypeError)
    expect(() => stringify(null as never)).toThrow(TypeError)
    expect(() => stringify(Symbol.for('registered') as never)).toThrow(TypeError)
    expect(stringify(Symbol('x') as never)).toBe('')
    expect(stringify(Object.assign(() => {}, { page: '1' }))).toBe('page=1')

    // Non-string inputs to strictEncoder/defaultEncoder match HEAD (numbers coerce, null/undefined/arrays throw TypeError)
    expect(strictEncoder(42 as unknown as string)).toBe('42')
    expect(defaultEncoder(42 as unknown as string)).toBe('42')
    expect(() => strictEncoder(null as unknown as string)).toThrow(TypeError)
    expect(() => defaultEncoder(null as unknown as string)).toThrow(TypeError)
    expect(() => strictEncoder(['a'] as unknown as string)).toThrow(TypeError)
    expect(() => defaultEncoder(['a'] as unknown as string)).toThrow(TypeError)
    expect(() => toWellFormedFallback(null as unknown as string)).toThrow(TypeError)
    expect(toWellFormedFallback(42 as unknown as string)).toBe(42)

    // Non-string arraySeparator and custom encoders returning undefined fall back to HEAD split/map/join behavior
    expect(
      stringify(
        { items: ['a::b'] },
        { arrayFormat: 'separator', arraySeparator: ['::'] as unknown as string }
      )
    ).toBe('items=a%3A%3Ab')
    expect(
      stringify(
        { a: ['x,y'] },
        {
          arrayFormat: 'comma',
          encoder: (s) => (s === 'x' ? (undefined as unknown as string) : s),
        }
      )
    ).toBe('a=%2Cy')

    // Non-string custom encoder returns match HEAD (allowDots calls .replace; empty array avoids eager key coercion)
    expect(() =>
      stringify(
        { a: '1' },
        { allowDots: true, encoder: () => ['k'] as unknown as string }
      )
    ).toThrow(TypeError)
    expect(
      stringify(
        { a: [] },
        { encoder: () => Symbol('k') as unknown as string }
      )
    ).toBe('')

    // Avoid extra length read before loop on proxied arrays
    let lengthReads = 0
    const proxied = new Proxy(['x'], {
      get(target, prop, receiver) {
        if (prop === 'length') {
          lengthReads += 1
          return lengthReads === 1 ? 1 : 0
        }
        return Reflect.get(target, prop, receiver)
      },
    })
    expect(stringify({ list: proxied })).toBe('list[]=x')
  })
})
