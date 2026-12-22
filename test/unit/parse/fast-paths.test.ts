import { describe, expect, it, vi } from 'vitest'
import { defaultDecoder } from '../../../src/parse/decoder.js'
import { parse } from '../../../src/parse/parse.js'
import { parseType } from '../../../src/parse/type-parser.js'

describe('decoding without unnecessary URI conversion', () => {
  it.each([
    ['', ''],
    ['plain-._~123', 'plain-._~123'],
    ['你好🚀', '你好🚀'],
    ['\uD800', '\uD800'],
    ['\uDC00', '\uDC00'],
    ['a+b++c', 'a b  c'],
    ['%2B+%252B', '+ %2B'],
    ['%E6%9D%B1%E4%BA%AC', '東京'],
    ['%ZZ+space', '%ZZ space'],
    ['good%20bad%E2%28%A1+', 'good%20bad%E2%28%A1 '],
  ])('decodes %j as %j', (input, expected) => {
    expect(defaultDecoder(input)).toBe(expected)
  })
})

describe('flat and nested parse paths', () => {
  it('keeps numeric root keys in a null-prototype object and preserves duplicate order', () => {
    const result = parse('2=two&0=zero&item=first&item=second&empty&toString=own')
    expect(result).toEqual({
      0: 'zero', 2: 'two', item: ['first', 'second'], empty: '', toString: 'own',
    })
    expect(Object.getPrototypeOf(result)).toBeNull()
    expect(Object.keys(result)).toEqual(['0', '2', 'item', 'empty', 'toString'])
  })

  it('retains scalar types and aggregate arrays without nested keys', () => {
    expect(parse('items=1,2,3&active=true&nil=null&empty=', {
      arrayFormat: 'comma', parseNumbers: true, parseBooleans: true, parseNulls: true,
    })).toEqual({ items: [1, 2, 3], active: true, nil: null, empty: '' })
  })

  it('keeps encoded structural characters literal and blocks decoded unsafe keys', () => {
    const result = parse('a%5Bb%5D=1&a%2Eb=2&%5F%5Fproto%5F%5F=bad&constructor=bad&prototype=bad', {
      allowDots: true,
    })
    expect(result).toEqual({ 'a[b]': '1', 'a.b': '2' })
    expect(Object.getPrototypeOf(result)).toBeNull()
  })

  it('runs custom decoders for plain keys and values in their original order', () => {
    const decoder = vi.fn((value: string, decode: (input: string) => string) => decode(value))
    expect(parse('plain=value&user[name]=Alice&__proto__=ignored&plain=next', { decoder }))
      .toEqual({ plain: ['value', 'next'], user: { name: 'Alice' } })
    expect(decoder.mock.calls.map(([value]) => value))
      .toEqual(['plain', 'value', 'user', 'name', 'Alice', '__proto__', 'plain', 'next'])
  })

  it('does not interpret structural characters returned by a custom decoder', () => {
    expect(parse('alias=value', {
      decoder: (value) => value === 'alias' ? 'user[name]' : value,
    })).toEqual({ 'user[name]': 'value' })
  })

  it('disables custom decoding with decode: false', () => {
    const decoder = vi.fn(() => 'unexpected')
    expect(parse('a%2Bb=c+d', { decode: false, decoder })).toEqual({ 'a%2Bb': 'c+d' })
    expect(decoder).not.toHaveBeenCalled()
  })

  it('checks the complete parameter count before calling a decoder', () => {
    const decoder = vi.fn((value: string) => value)
    expect(() => parse('a=1&&b=2&&c=3', { parameterLimit: 2, decoder }))
      .toThrow('Query parameter count exceeds parameterLimit of 2')
    expect(() => parse('a=12345', { maxInputLength: 4, decoder }))
      .toThrow('Query string length exceeds maxInputLength of 4')
    expect(decoder).not.toHaveBeenCalled()
    expect(parse('&&', { parameterLimit: 0, decoder })).toEqual({})
    expect(() => parse('&&a=1', { parameterLimit: 0, decoder })).toThrow(RangeError)
    expect(decoder).not.toHaveBeenCalled()
  })

  it('converts nested arrays after flat pairs and retains shape precedence', () => {
    expect(parse('plain=first&plain=second&items=discarded&items[2]=two&items[]=three'))
      .toEqual({ plain: ['first', 'second'], items: ['two', 'three'] })
    expect(parse('items[2]=two&items[]=three&items=discarded&plain=last'))
      .toEqual({ items: ['two', 'three'], plain: 'last' })
  })

  it('preserves depth flattening and semicolon array separators', () => {
    expect(parse('user[tags][0]=first&user[tags][1]=second', { depth: 1 }))
      .toEqual({ user: { 'tags.0': 'first', 'tags.1': 'second' } })
    expect(parse('user[tags][0]=first', { depth: 0 }))
      .toEqual({ 'user.tags.0': 'first' })
    expect(parse('items=first;second&other=last', {
      allowSemicolon: true, arrayFormat: 'separator', arraySeparator: ';',
    })).toEqual({ items: ['first', 'second'], other: 'last' })
  })

  it('handles malformed bracket keys, large numeric indices, and parameterLimit without custom decoder', () => {
    expect(parse.length).toBe(1)
    expect(parse('a]b[c]=1')).toEqual({ ab: { c: '1' } })
    expect(parse('a][b]=1')).toEqual({ a: { b: '1' } })
    expect(parse('items[4294967296]=second&items[4294967295]=first'))
      .toEqual({ items: ['first', 'second'] })
    expect(parse('items[1000000000000000]=big&items[0]=small'))
      .toEqual({ items: ['small', 'big'] })
    expect(parse('items[01]=leading-zero')).toEqual({ items: { '01': 'leading-zero' } })
    expect(parse('user[tags][]=a|b', {
      arrayFormat: 'bracket-separator',
      arraySeparator: '|',
    })).toEqual({ user: { tags: ['a', 'b'] } })
    expect(parse('user[name]=a%20b', { decode: false }))
      .toEqual({ user: { name: 'a%20b' } })
    expect(() => parse('a=1&b=2&c=3', { parameterLimit: 2 }))
      .toThrow('Query parameter count exceeds parameterLimit of 2')
    expect(() => parse('a=1;b=2;c=3', { allowSemicolon: true, parameterLimit: 2 }))
      .toThrow('Query parameter count exceeds parameterLimit of 2')
    expect(parse('inf=Infinity&neg=-Infinity&sci=1E%2B3&bad=1e', { parseNumbers: true }))
      .toEqual({ inf: Infinity, neg: -Infinity, sci: 1000, bad: '1e' })
    expect(() => parseType(42 as unknown as string, { parseNumbers: true })).toThrow(TypeError)
    expect(parseType(undefined as unknown as string, { parseNumbers: true })).toBeUndefined()
  })

  it('prevents MAX_SAFE_INTEGER cursor stalls, enforces early parameterLimit, and stays linear on valueless queries', () => {
    // Cursor must preserve HEAD's numeric increment whenever it advances
    // (e.g. 9007199254740994 + 1 rounds to 9007199254740996 -> valid array)
    // and transition to BigInt only when float64 increment would stall.
    expect(
      parse('items[9007199254740994]=a&items[]=b')
    ).toEqual({ items: ['a', 'b'] })
    expect(
      parse('items[9007199254740991]=a&items[]=b')
    ).toEqual({ items: ['a', 'b'] })
    expect(
      parse('items[9007199254740991]=a&items[]=b&items[]=c')
    ).toEqual({
      items: {
        '9007199254740991': 'a',
        '9007199254740992': 'b',
        '9007199254740993': 'c',
      },
    })
    expect(
      parse('items[9007199254740992]=a&items[]=b')
    ).toEqual({
      items: {
        '9007199254740992': 'a',
        '9007199254740993': 'b',
      },
    })

    // Early parameterLimit rejection before processing any pair (even with huge indices)
    expect(() =>
      parse('items[9007199254740992]=a&items[]=b&c=3', { parameterLimit: 2 })
    ).toThrow('Query parameter count exceeds parameterLimit of 2')

    // Linear time on large valueless queries (no '=' anywhere)
    const valueless = Array.from({ length: 10_000 }, (_, i) => `k${i}`).join('&')
    const parsedValueless = parse(valueless, {
      parameterLimit: Number.POSITIVE_INFINITY,
      maxInputLength: Number.POSITIVE_INFINITY,
    })
    expect(Object.keys(parsedValueless)).toHaveLength(10_000)
    expect(parsedValueless.k0).toBe('')
    expect(parsedValueless.k9999).toBe('')
  })

  it('preserves own-enumerable option spread semantics (ignores inherited options, validates explicit undefined/null)', () => {
    const inherited = Object.create({
      parameterLimit: Number.POSITIVE_INFINITY,
      decode: false,
    }) as Record<string, unknown>
    expect(() => parse('a=1&b=2&c=3', { ...inherited, parameterLimit: 2 })).toThrow(RangeError)
    expect(parse('a=hello%20world', inherited)).toEqual({ a: 'hello world' })
    expect(() => parse('a=1&b=2', Object.assign(Object.create({ parameterLimit: Number.POSITIVE_INFINITY }), { parameterLimit: 1 }))).toThrow(RangeError)
    expect(() => parse('a=1', { parameterLimit: undefined as unknown as number })).toThrow(RangeError)
    expect(() => parse('a=1', { depth: null as unknown as number })).toThrow(RangeError)
  })

  it('preserves parity when a custom decoder returns non-string key segments', () => {
    expect(
      parse('a[1]=x', {
        decoder: (s) => (s === '1' ? (1 as unknown as string) : s),
      })
    ).toEqual({ a: ['x'] })

    expect(
      parse('a[b]=x', {
        depth: 1,
        decoder: (s) => (s === 'b' ? (undefined as unknown as string) : s),
      })
    ).toEqual({ a: { '': 'x' } })

    const sparseParsed = parse('a[b]=x', {
      decoder: (s) => (s === 'x' ? (Array.from({ length: 0 }).concat(Array(2)) as unknown as string) : s),
    })
    const nested = sparseParsed.a as Record<string, unknown>
    const arr = nested.b as unknown[]
    expect(Array.isArray(arr)).toBe(true)
    expect(arr.length).toBe(2)
    expect(0 in arr).toBe(false)
    expect(1 in arr).toBe(false)
  })
})
