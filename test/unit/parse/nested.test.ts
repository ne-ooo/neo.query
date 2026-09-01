/**
 * Nested object parsing tests
 */

import { describe, it, expect } from 'vitest'
import { parse } from '../../../src/parse/parse.js'

describe('parse - Bracket Notation', () => {
  it('should parse simple bracket notation', () => {
    expect(parse('user[name]=John')).toEqual({
      user: { name: 'John' },
    })
  })

  it('should parse multiple properties in bracket notation', () => {
    expect(parse('user[name]=John&user[age]=30')).toEqual({
      user: { name: 'John', age: '30' },
    })
  })

  it('should parse nested bracket notation', () => {
    expect(parse('user[address][city]=NYC')).toEqual({
      user: {
        address: {
          city: 'NYC',
        },
      },
    })
  })

  it('should parse deeply nested structures', () => {
    expect(parse('a[b][c][d][e]=value')).toEqual({
      a: {
        b: {
          c: {
            d: {
              e: 'value',
            },
          },
        },
      },
    })
  })

  it('should handle mixed nested and simple keys', () => {
    expect(parse('user[name]=John&email=john@example.com&user[age]=30')).toEqual({
      user: { name: 'John', age: '30' },
      email: 'john@example.com',
    })
  })
})

describe('parse - Dot Notation', () => {
  it('should parse dot notation when allowDots is true', () => {
    expect(parse('user.name=John', { allowDots: true })).toEqual({
      user: { name: 'John' },
    })
  })

  it('should NOT parse dot notation by default', () => {
    expect(parse('user.name=John')).toEqual({
      'user.name': 'John',
    })
  })

  it('should parse nested dot notation', () => {
    expect(parse('user.address.city=NYC', { allowDots: true })).toEqual({
      user: {
        address: {
          city: 'NYC',
        },
      },
    })
  })

  it('should parse multiple properties with dot notation', () => {
    expect(parse('user.name=John&user.age=30', { allowDots: true })).toEqual({
      user: {
        name: 'John',
        age: '30',
      },
    })
  })

  it('should compose dot notation with indexed arrays', () => {
    expect(
      parse('user.tags[0]=a&user.tags[1]=b', {
        allowDots: true,
        arrayFormat: 'index',
      })
    ).toEqual({ user: { tags: ['a', 'b'] } })
  })

  it('should compose indexed arrays with following dot segments', () => {
    expect(
      parse('users[0].name=Alice&users[1].name=Bob', {
        allowDots: true,
        arrayFormat: 'index',
      })
    ).toEqual({ users: [{ name: 'Alice' }, { name: 'Bob' }] })
  })

  it('should parse deep mixed bracket and dot paths', () => {
    expect(parse('a.b[0].c[d].e=value', { allowDots: true })).toEqual({
      a: { b: [{ c: { d: { e: 'value' } } }] },
    })
  })

  it('should preserve encoded dots and brackets as literal key data', () => {
    expect(
      parse('user.literal%2Ekey=value&user.encoded%5Bkey%5D=other', {
        allowDots: true,
      })
    ).toEqual({
      user: {
        'literal.key': 'value',
        'encoded[key]': 'other',
      },
    })
  })
})

describe('parse - Array Indices', () => {
  it('should parse bracket notation with indices', () => {
    expect(parse('items[0]=foo&items[1]=bar&items[2]=baz')).toEqual({
      items: ['foo', 'bar', 'baz'],
    })
  })

  it('should handle non-sequential indices', () => {
    expect(parse('items[2]=baz&items[0]=foo&items[1]=bar')).toEqual({
      items: ['foo', 'bar', 'baz'],
    })
  })

  it('should handle sparse arrays', () => {
    expect(parse('items[0]=foo&items[2]=baz')).toEqual({
      items: ['foo', 'baz'],
    })
  })

  it('should parse nested objects inside arrays', () => {
    expect(parse('users[0][name]=Alice&users[0][age]=25')).toEqual({
      users: [{ name: 'Alice', age: '25' }],
    })
  })

  it('should parse multiple items in array with nested objects', () => {
    expect(parse('users[0][name]=Alice&users[1][name]=Bob')).toEqual({
      users: [{ name: 'Alice' }, { name: 'Bob' }],
    })
  })
})

describe('parse - Empty Brackets (Array Push)', () => {
  it('should handle empty brackets as array indices', () => {
    // Empty brackets create numeric indices, which are converted to arrays
    expect(parse('items[]=foo&items[]=bar&items[]=baz')).toEqual({
      items: ['foo', 'bar', 'baz'],
    })
  })

  it('should auto-increment indices for empty brackets', () => {
    const result = parse('colors[]=red&colors[]=blue&colors[]=green')
    // Numeric indices are automatically converted to arrays
    expect(result).toEqual({
      colors: ['red', 'blue', 'green'],
    })
  })

  it('should append after explicit indices without rescanning prior values', () => {
    expect(parse('items[2]=explicit&items[]=next')).toEqual({
      items: ['explicit', 'next'],
    })
  })

  it('should handle large bracket arrays when the parameter limit is disabled', () => {
    const query = Array.from({ length: 5000 }, (_, index) => `items[]=${index}`).join('&')
    const result = parse(query, { parameterLimit: Number.POSITIVE_INFINITY })

    expect(result.items).toHaveLength(5000)
    expect((result.items as string[])[4999]).toBe('4999')
  })
})

describe('parse - Depth Limiting', () => {
  it('should respect default depth limit of 5', () => {
    // 5 levels deep should work
    expect(parse('a[b][c][d][e]=value')).toEqual({
      a: {
        b: {
          c: {
            d: {
              e: 'value',
            },
          },
        },
      },
    })
  })

  it('should flatten keys exceeding depth limit', () => {
    // 6 levels deep (exceeds default of 5)
    expect(parse('a[b][c][d][e][f]=value')).toEqual({
      a: {
        b: {
          c: {
            d: {
              e: {
                'f': 'value',
              },
            },
          },
        },
      },
    })
  })

  it('should allow custom depth limit', () => {
    expect(parse('a[b][c]=value', { depth: 2 })).toEqual({
      a: {
        b: {
          c: 'value',
        },
      },
    })

    // Exceeding custom depth of 2
    expect(parse('a[b][c][d]=value', { depth: 2 })).toEqual({
      a: {
        b: {
          'c.d': 'value',
        },
      },
    })
  })

  it('should require a finite non-negative safe integer depth', () => {
    const invalidDepths = [
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      1.5,
      101,
      Number.MAX_SAFE_INTEGER + 1,
    ]

    for (const depth of invalidDepths) {
      expect(() => parse('a[b]=value', { depth })).toThrow(RangeError)
    }

    expect(parse('a[b]=value', { depth: 1 })).toEqual({
      a: { b: 'value' },
    })
  })
})

describe('parse - Complex Nested Scenarios', () => {
  it('should parse real-world user object', () => {
    const query = 'user[name]=John&user[email]=john@example.com&user[address][city]=NYC&user[address][zip]=10001'
    expect(parse(query)).toEqual({
      user: {
        name: 'John',
        email: 'john@example.com',
        address: {
          city: 'NYC',
          zip: '10001',
        },
      },
    })
  })

  it('should parse form data with nested fields', () => {
    const query = 'profile[firstName]=Jane&profile[lastName]=Doe&profile[contact][email]=jane@example.com&profile[contact][phone]=555-1234'
    expect(parse(query)).toEqual({
      profile: {
        firstName: 'Jane',
        lastName: 'Doe',
        contact: {
          email: 'jane@example.com',
          phone: '555-1234',
        },
      },
    })
  })

  it('should handle mixed bracket and simple keys', () => {
    const query = 'name=value&nested[key]=data&simple=text'
    expect(parse(query)).toEqual({
      name: 'value',
      nested: { key: 'data' },
      simple: 'text',
    })
  })

  it('should combine type parsing with nested objects', () => {
    const query = 'user[id]=123&user[active]=true&user[score]=98.5'
    expect(parse(query, { parseNumbers: true, parseBooleans: true })).toEqual({
      user: {
        id: 123,
        active: true,
        score: 98.5,
      },
    })
  })

  it('should post-process arrays nested inside array elements', () => {
    expect(
      parse('users[0][tags][0]=a&users[0][tags][1]=b')
    ).toEqual({
      users: [{ tags: ['a', 'b'] }],
    })
  })

  it('should make nested structures win over scalars in either order', () => {
    const scalarFirst = parse('a=1&a[b]=2')
    const nestedFirst = parse('a[b]=2&a=1')

    expect(scalarFirst).toEqual({ a: { b: '2' } })
    expect(nestedFirst).toEqual(scalarFirst)
  })

  it('should apply shape precedence at deeper paths and array paths', () => {
    expect(parse('a[b]=1&a[b][c]=2')).toEqual({ a: { b: { c: '2' } } })
    expect(parse('a[b][c]=2&a[b]=1')).toEqual({ a: { b: { c: '2' } } })
    expect(parse('a=1&a[]=2')).toEqual({ a: ['2'] })
    expect(parse('a[]=2&a=1')).toEqual({ a: ['2'] })
  })
})

describe('parse - Edge Cases', () => {
  it('should handle duplicate nested keys', () => {
    // Same nested path multiple times
    expect(parse('user[name]=John&user[name]=Jane')).toEqual({
      user: {
        name: ['John', 'Jane'],
      },
    })
  })

  it('should handle empty nested values', () => {
    expect(parse('user[name]=')).toEqual({
      user: { name: '' },
    })
  })

  it('should handle special characters in nested values', () => {
    expect(parse('user[bio]=Hello%20World%21')).toEqual({
      user: { bio: 'Hello World!' },
    })
  })

  it('should convert numeric indices to arrays', () => {
    // Single numeric index still creates an array
    expect(parse('data[123]=value')).toEqual({
      data: ['value'],
    })
  })

  it('should keep mixed keys as objects', () => {
    // Mix of numeric and string keys keeps as object
    expect(parse('data[0]=value&data[name]=foo')).toEqual({
      data: { 0: 'value', name: 'foo' },
    })
  })
})
