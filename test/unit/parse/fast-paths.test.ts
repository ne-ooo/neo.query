import { describe, expect, it, vi } from 'vitest'
import { defaultDecoder } from '../../../src/parse/decoder.js'
import { parse } from '../../../src/parse/parse.js'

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
    expect(parse('items=first;second&other=last', {
      allowSemicolon: true, arrayFormat: 'separator', arraySeparator: ';',
    })).toEqual({ items: ['first', 'second'], other: 'last' })
  })
})
