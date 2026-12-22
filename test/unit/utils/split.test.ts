import { describe, expect, it } from 'vitest'
import { splitQuery } from '../../../src/utils/split.js'

describe('bounded query splitting', () => {
  it('matches native single-character splitting across limits and empty pairs', () => {
    for (const separator of ['&', ';', '|', '\uD83D']) {
      for (let mask = 0; mask < 128; mask++) {
        const query = Array.from({ length: 7 }, (_, index) =>
          mask & (1 << index) ? separator : `key${index}=value`
        ).join('')
        for (const omitEmpty of [false, true]) {
          for (const limit of [0, 1, 2, 10, Infinity, Number.MAX_SAFE_INTEGER]) {
            const all = query.split(separator).filter((pair) => !omitEmpty || pair !== '')
            expect(splitQuery(query, limit, separator, omitEmpty)).toEqual(all.slice(0, limit))
          }
        }
      }
    }
  })

  it('preserves empty input, missing separators, and trailing empty pairs', () => {
    expect(splitQuery('')).toEqual([])
    expect(splitQuery('value', Infinity, '')).toEqual(['value'])
    expect(splitQuery('&', Infinity, '&')).toEqual(['', ''])
    expect(splitQuery('&&', Infinity, '&', true)).toEqual([])
    expect(splitQuery('a=1&&', 2)).toEqual(['a=1', ''])
    expect(splitQuery('a=1&&', 2, '&', true)).toEqual(['a=1'])
  })

  it('retains multiple separator characters and their parameter limits', () => {
    expect(splitQuery('&a=1;;b=2&c=3;', 2, '&;', true)).toEqual(['a=1', 'b=2'])
    expect(splitQuery('a=1|b=2;c=3', Infinity, '|;')).toEqual(['a=1', 'b=2', 'c=3'])
    expect(splitQuery('&&', 2, '&&')).toEqual(['', ''])
  })

  it('validates limits before scanning even empty input', () => {
    for (const limit of [-1, 1.5, NaN, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => splitQuery('', limit)).toThrow(RangeError)
      expect(() => splitQuery('a=1', limit)).toThrow(RangeError)
    }
  })
})
