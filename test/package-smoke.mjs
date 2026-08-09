import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const packageJson = require('@lpm.dev/neo.query/package.json')
const entries = {
  '@lpm.dev/neo.query': [
    'parse',
    'stringify',
    'extract',
    'parseUrl',
    'stringifyUrl',
    'toSearchParams',
    'fromSearchParams',
    'pick',
    'exclude',
  ],
  '@lpm.dev/neo.query/parse': [
    'parse',
    'decodeValue',
    'defaultDecoder',
    'parseType',
  ],
  '@lpm.dev/neo.query/stringify': [
    'stringify',
    'encodeKey',
    'encodeValue',
    'strictEncoder',
    'defaultEncoder',
  ],
  '@lpm.dev/neo.query/url': ['extract', 'parseUrl', 'stringifyUrl'],
  '@lpm.dev/neo.query/compat': ['toSearchParams', 'fromSearchParams'],
  '@lpm.dev/neo.query/utils': ['splitQuery', 'splitPair', 'pick', 'exclude'],
}

for (const [specifier, expectedExports] of Object.entries(entries)) {
  const esm = await import(specifier)
  const cjs = require(specifier)

  for (const expectedExport of expectedExports) {
    assert.equal(typeof esm[expectedExport], 'function', `${specifier} ESM ${expectedExport}`)
    assert.equal(typeof cjs[expectedExport], 'function', `${specifier} CJS ${expectedExport}`)
  }
}

assert.ok(packageJson.files.includes('.lpm/skills'))
assert.ok(!packageJson.files.includes('.lpm'))

for (const exportTarget of Object.values(packageJson.exports)) {
  if (typeof exportTarget !== 'object' || exportTarget === null) continue

  for (const condition of ['types', 'import', 'require']) {
    const relativePath = exportTarget[condition]
    assert.equal(typeof relativePath, 'string', `Missing ${condition} export target`)

    const outputPath = fileURLToPath(new URL(`../${relativePath}`, import.meta.url))
    assert.ok(existsSync(outputPath), `Missing package output: ${relativePath}`)

    if (condition === 'import' || condition === 'require') {
      assert.ok(existsSync(`${outputPath}.map`), `Missing source map: ${relativePath}.map`)
    }
  }
}

const skillsDirectory = fileURLToPath(new URL('../.lpm/skills', import.meta.url))
for (const filename of readdirSync(skillsDirectory).filter((name) => name.endsWith('.md'))) {
  const source = readFileSync(`${skillsDirectory}/${filename}`, 'utf8')
  const skillVersion = source.match(/^version:\s*["']?([^"'\n]+)["']?$/m)?.[1]
  assert.equal(skillVersion, packageJson.version, `${filename} version must match package.json`)
}

const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
assert.match(changelog, /^## \[Unreleased\]$/m)

const { parse, stringify } = await import('@lpm.dev/neo.query')
const original = { 'a[b]': ['x&y', 'z+q'] }
const query = stringify(original, { arrayFormat: 'index' })
assert.equal(JSON.stringify(parse(query, { arrayFormat: 'index' })), JSON.stringify(original))
assert.throws(() => parse('a[b]=value', { depth: Infinity }), RangeError)

console.log(`Package smoke test passed for ${Object.keys(entries).length} public entries.`)
