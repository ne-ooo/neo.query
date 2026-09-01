/**
 * Basic parse tests
 */

import { describe, it, expect } from 'vitest'
import { parse } from '../../../src/parse/parse.js'

describe('parse - Basic Functionality', () => {
  it('should parse simple key-value pairs', () => {
    expect(parse('foo=bar')).toEqual({ foo: 'bar' })
    expect(parse('foo=bar&baz=qux')).toEqual({ foo: 'bar', baz: 'qux' })
  })

  it('should handle empty query string', () => {
    expect(parse('')).toEqual({})
    expect(parse('?')).toEqual({})
    expect(parse('#')).toEqual({})
  })

  it('should strip leading ? or #', () => {
    expect(parse('?foo=bar')).toEqual({ foo: 'bar' })
    expect(parse('#foo=bar')).toEqual({ foo: 'bar' })
  })

  it('should handle keys without values', () => {
    expect(parse('foo')).toEqual({ foo: '' })
    expect(parse('foo&bar=baz')).toEqual({ foo: '', bar: 'baz' })
  })

  it('should handle values with = signs', () => {
    expect(parse('foo=bar=baz')).toEqual({ foo: 'bar=baz' })
    expect(parse('foo=bar=baz=qux')).toEqual({ foo: 'bar=baz=qux' })
  })

  it('should use ampersands as the default parameter separator', () => {
    expect(parse('foo=bar&baz=qux')).toEqual({ foo: 'bar', baz: 'qux' })
    expect(parse('foo=bar;baz=qux')).toEqual({ foo: 'bar;baz=qux' })
  })

  it('should require an explicit option for legacy semicolon separators', () => {
    expect(parse('foo=bar;baz=qux', { allowSemicolon: true })).toEqual({
      foo: 'bar',
      baz: 'qux',
    })
    expect(parse('foo=bar&baz=qux;quux=corge', { allowSemicolon: true })).toEqual({
      foo: 'bar',
      baz: 'qux',
      quux: 'corge',
    })
  })

  it('should reject parameter-limit overflow instead of truncating input', () => {
    expect(parse('a=1&b=2', { parameterLimit: 2 })).toEqual({ a: '1', b: '2' })
    expect(() => parse('a=1&b=2&c=3', { parameterLimit: 2 })).toThrow(
      'Query parameter count exceeds parameterLimit of 2'
    )
    expect(parse('&&a=1&&b=2&&', { parameterLimit: 2 })).toEqual({
      a: '1',
      b: '2',
    })
  })

  it('should skip empty pairs', () => {
    expect(parse('foo=bar&&baz=qux')).toEqual({ foo: 'bar', baz: 'qux' })
    expect(parse('&&foo=bar&&')).toEqual({ foo: 'bar' })
  })

  it('should skip pairs with empty keys', () => {
    expect(parse('=value')).toEqual({})
    expect(parse('foo=bar&=value&baz=qux')).toEqual({ foo: 'bar', baz: 'qux' })
  })
})

describe('parse - URI Decoding', () => {
  it('should decode URI components by default', () => {
    expect(parse('foo=hello%20world')).toEqual({ foo: 'hello world' })
    expect(parse('foo=a%2Bb')).toEqual({ foo: 'a+b' })
    expect(parse('foo=%E2%9C%93')).toEqual({ foo: '✓' })
  })

  it('should decode form-style plus signs without changing encoded plus signs', () => {
    expect(parse('message=hello+world&literal=a%2Bb')).toEqual({
      message: 'hello world',
      literal: 'a+b',
    })
  })

  it('should decode keys', () => {
    expect(parse('hello%20world=foo')).toEqual({ 'hello world': 'foo' })
  })

  it('should handle malformed URI encoding gracefully', () => {
    // Invalid percent encoding should return original string
    expect(parse('foo=%E2%28%A1')).toEqual({ foo: '%E2%28%A1' })
  })

  it('should allow disabling decoding', () => {
    expect(parse('foo=hello%20world', { decode: false })).toEqual({
      foo: 'hello%20world',
    })
  })
})

describe('parse - Duplicate Keys (Arrays)', () => {
  it('should convert duplicate keys to arrays', () => {
    expect(parse('foo=bar&foo=baz')).toEqual({ foo: ['bar', 'baz'] })
    expect(parse('foo=1&foo=2&foo=3')).toEqual({ foo: ['1', '2', '3'] })
  })

  it('should handle mixed single and duplicate keys', () => {
    expect(parse('foo=bar&baz=qux&foo=quux')).toEqual({
      foo: ['bar', 'quux'],
      baz: 'qux',
    })
  })

  it('should maintain order for duplicate keys', () => {
    const result = parse('foo=first&bar=1&foo=second&foo=third')
    expect(result.foo).toEqual(['first', 'second', 'third'])
  })
})

describe('parse - Resource Limits', () => {
  it('should reject input beyond the default parameter limit', () => {
    const query = Array.from({ length: 1005 }, (_, index) => `key${index}=value`).join('&')
    const accepted = Array.from(
      { length: 1000 },
      (_, index) => `key${index}=value`
    ).join('&')

    expect(Object.keys(parse(accepted))).toHaveLength(1000)
    expect(() => parse(query)).toThrow(
      'Query parameter count exceeds parameterLimit of 1000'
    )
  })

  it('should support custom and disabled parameter limits', () => {
    const query = 'a=1&b=2&c=3'

    expect(() => parse(query, { parameterLimit: 2 })).toThrow(
      'Query parameter count exceeds parameterLimit of 2'
    )
    expect(parse(query, { parameterLimit: Number.POSITIVE_INFINITY })).toEqual({
      a: '1',
      b: '2',
      c: '3',
    })
  })

  it('should reject oversized input before parsing it', () => {
    expect(() => parse('a=123', { maxInputLength: 4 })).toThrow(RangeError)
    expect(parse('a=1', { maxInputLength: 3 })).toEqual({ a: '1' })
  })

  it('should reject invalid resource limits', () => {
    expect(() => parse('a=1', { parameterLimit: -1 })).toThrow(RangeError)
    expect(() => parse('a=1', { maxInputLength: Number.NaN })).toThrow(RangeError)
  })
})
