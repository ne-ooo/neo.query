import { describe, expect, it } from 'vitest'
import { parse } from '../../../src/parse/parse.js'
import { stringify } from '../../../src/stringify/stringify.js'
import type { ArrayFormat, StringifiableQuery } from '../../../src/types.js'

type GeneratedValue = string | GeneratedObject | GeneratedValue[]
interface GeneratedObject {
  [key: string]: GeneratedValue
}

const TEXT_SAMPLES = [
  'amp&ersand',
  'equals=value',
  'percent%value',
  'plus+value',
  'bracket[value]',
  'dot.value',
  'space value',
  'semi;colon',
  'hash#value',
  'comma,value',
  'pipe|value',
  'unicode-你好-🚀',
]

function createRandom(seed: number): () => number {
  let state = seed >>> 0

  return () => {
    state += 0x6D2B79F5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

function randomInteger(random: () => number, maximum: number): number {
  return Math.floor(random() * maximum)
}

function createGenerator(seed: number): () => GeneratedObject {
  const random = createRandom(seed)
  let serial = seed * 17

  const createText = (): string => {
    const sample = TEXT_SAMPLES[serial % TEXT_SAMPLES.length]!
    serial++
    return `${sample}:${randomInteger(random, 1_000_000)}`
  }

  const createKey = (used: Set<string>): string => {
    let key = createText()
    while (used.has(key) || /^\d+$/.test(key)) key = createText()
    used.add(key)
    return key
  }

  const createArray = (depth: number): GeneratedValue[] => {
    const length = 1 + randomInteger(random, 3)
    const kind = depth >= 3 ? 0 : randomInteger(random, 3)

    return Array.from({ length }, () => {
      if (kind === 1) return createObject(depth + 1)
      if (kind === 2) return createArray(depth + 1)
      return createText()
    })
  }

  const createObject = (depth: number): GeneratedObject => {
    const result: GeneratedObject = {}
    const used = new Set<string>()
    const size = 1 + randomInteger(random, 4)

    for (let index = 0; index < size; index++) {
      const key = createKey(used)
      const kind = depth >= 3 ? 0 : randomInteger(random, 3)

      if (kind === 1) result[key] = createObject(depth + 1)
      else if (kind === 2) result[key] = createArray(depth + 1)
      else result[key] = createText()
    }

    return result
  }

  return () => createObject(0)
}

describe('parse + stringify - deterministic generative round trips', () => {
  it('round-trips bounded acyclic nested data with reserved characters', () => {
    for (let seed = 1; seed <= 128; seed++) {
      const original = createGenerator(seed)()
      const options = {
        arrayFormat: 'index' as const,
        depth: 8,
        maxDepth: 8,
      }
      const query = stringify(original as StringifiableQuery, options)

      expect(parse(query, options), `failed for seed ${seed}: ${query}`).toEqual(original)
    }
  })

  it('round-trips mixed dot and indexed array paths', () => {
    const original = {
      user: { tags: ['a', 'b'] },
      users: [{ name: 'Alice' }, { name: 'Bob' }],
      matrix: [['a', 'b'], ['c', 'd']],
    }
    const options = {
      allowDots: true,
      arrayFormat: 'index' as const,
      depth: 8,
      maxDepth: 8,
    }

    expect(parse(stringify(original, options), options)).toEqual(original)
  })

  it('round-trips generated primitive arrays in all six formats', () => {
    const formats: Array<{
      arrayFormat: ArrayFormat
      arraySeparator?: string
    }> = [
      { arrayFormat: 'bracket' },
      { arrayFormat: 'index' },
      { arrayFormat: 'comma' },
      { arrayFormat: 'separator', arraySeparator: '|' },
      { arrayFormat: 'repeat' },
      { arrayFormat: 'bracket-separator', arraySeparator: '|' },
    ]

    for (const options of formats) {
      for (let seed = 1; seed <= 32; seed++) {
        const random = createRandom(seed * 101)
        const key = `${TEXT_SAMPLES[seed % TEXT_SAMPLES.length]}:${seed}`
        const length = 2 + randomInteger(random, 5)
        const values = Array.from({ length }, (_, index) => {
          const sample = TEXT_SAMPLES[(seed + index) % TEXT_SAMPLES.length]!
          return `${sample}:${randomInteger(random, 1_000_000)}`
        })
        const original = { [key]: values }
        const query = stringify(original, options)

        expect(
          parse(query, options),
          `failed for ${options.arrayFormat}, seed ${seed}: ${query}`
        ).toEqual(original)
      }
    }
  })
})
