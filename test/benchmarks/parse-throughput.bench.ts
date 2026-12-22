import { bench, describe } from 'vitest'
import { parse } from '../../src/parse/parse.js'
import type { ParseOptions } from '../../src/types.js'

export let result: unknown
const timing = { warmupTime: 100, time: 300 }

console.info(`Runtime: Node.js ${process.versions.node}, ${process.platform}/${process.arch}`)

describe('Parse throughput', () => {
  const cases: Array<[string, string, ParseOptions?]> = [
    ['3 flat pairs', 'foo=bar&baz=qux&hello=world'],
    ['100 flat pairs', Array.from({ length: 100 }, (_, i) => `key${i}=value${i}`).join('&')],
    ['1,000 flat pairs', Array.from({ length: 1_000 }, (_, i) => `key${i}=value${i}`).join('&')],
    ['1,000 bracket items', Array.from({ length: 1_000 }, (_, i) => `items[]=${i}`).join('&')],
    ['nested mixed query', 'search=laptop&price[min]=100&price[max]=500&tags[]=new&tags[]=sale&page=2'],
    ['encoded Unicode and plus signs', 'name=Jos%C3%A9+Smith&city=%E6%9D%B1%E4%BA%AC&literal=a%2Bb'],
    ['long plain value', `value=${'x'.repeat(50_000)}`],
    ['malformed escapes', 'a=%E2%28%A1&b=%ZZ+space&c=100%'],
    ['semicolon pairs', 'foo=bar;baz=qux;hello=world', { allowSemicolon: true }],
    ['custom decoder', 'foo=bar&baz=qux&hello=world', { decoder: (value, decode) => decode(value) }],
    ['typed comma values', 'items=1,2,3&active=true&empty=null', {
      arrayFormat: 'comma', parseNumbers: true, parseBooleans: true, parseNulls: true,
    }],
  ]

  for (const [name, query, options] of cases) {
    bench(name, () => {
      result = parse(query, options)
    }, timing)
  }
})
