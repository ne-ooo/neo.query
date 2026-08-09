import { afterEach, describe, expect, it } from 'vitest'
import { parse } from '../../../src/parse/parse.js'
import { exclude } from '../../../src/utils/exclude.js'
import { pick } from '../../../src/utils/pick.js'

const POLLUTED_KEY = 'neoQueryPolluted'

afterEach(() => {
  delete (Object.prototype as Record<string, unknown>)[POLLUTED_KEY]
})

describe('prototype pollution protection', () => {
  it('blocks __proto__ paths while preserving safe parameters', () => {
    const result = parse(`__proto__[${POLLUTED_KEY}]=yes&safe=value`)

    expect(({} as Record<string, unknown>)[POLLUTED_KEY]).toBeUndefined()
    expect(result).toEqual({ safe: 'value' })
    expect(Object.getPrototypeOf(result)).toBeNull()
  })

  it('blocks encoded and deeply nested prototype paths', () => {
    const result = parse(
      `safe[%5F%5Fproto%5F%5F][${POLLUTED_KEY}]=yes&safe[value]=ok`
    )

    expect(({} as Record<string, unknown>)[POLLUTED_KEY]).toBeUndefined()
    expect(result).toEqual({ safe: { value: 'ok' } })
  })

  it('blocks constructor and prototype path segments', () => {
    const result = parse(
      `constructor[prototype][${POLLUTED_KEY}]=yes&safe[prototype][value]=bad&ok=yes`
    )

    expect(({} as Record<string, unknown>)[POLLUTED_KEY]).toBeUndefined()
    expect(result).toEqual({ ok: 'yes' })
  })

  it('does not pick inherited or prototype-related paths', () => {
    const source = JSON.parse(
      `{"__proto__":{"${POLLUTED_KEY}":"yes"},"safe":"value"}`
    )

    const result = pick(source, [
      `__proto__.${POLLUTED_KEY}`,
      'toString',
      'safe',
    ])

    expect(({} as Record<string, unknown>)[POLLUTED_KEY]).toBeUndefined()
    expect(result).toEqual({ safe: 'value' })
    expect(Object.getPrototypeOf(result)).toBeNull()
  })

  it('does not traverse Object.prototype while excluding paths', () => {
    const originalToString = Object.prototype.toString

    const result = exclude({}, ['__proto__.toString', 'constructor.prototype'])

    expect(Object.prototype.toString).toBe(originalToString)
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'toString')).toBe(true)
    expect(result).toEqual({})
  })

  it('drops dangerous own keys while cloning for exclude', () => {
    const source = JSON.parse(
      `{"__proto__":{"${POLLUTED_KEY}":"yes"},"constructor":"bad","safe":"value"}`
    )

    const result = exclude(source, [])

    expect(({} as Record<string, unknown>)[POLLUTED_KEY]).toBeUndefined()
    expect(result).toEqual({ safe: 'value' })
    expect(Object.getPrototypeOf(result)).toBeNull()
  })
})
