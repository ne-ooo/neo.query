import {
  parse,
  stringify,
  type ParsedQuery,
  type ParsedValue,
  type StringifiableQuery,
  type StringifiableValue,
} from '@lpm.dev/neo.query'

const nestedArray: StringifiableValue = [['a', 'b'], ['c']]
const input: StringifiableQuery = {
  matrix: nestedArray,
  records: [[{ value: 'nested' }]],
}
const encoded = stringify(input, { arrayFormat: 'index' })
const output: ParsedQuery = parse(encoded, { arrayFormat: 'index' })
const parsedValue: ParsedValue = output.matrix

void parsedValue
