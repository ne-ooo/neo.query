# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/).

## [Unreleased]

### Performance

- Added unreserved-ASCII `Uint8Array(128)` fast paths, native
  `String.prototype.toWellFormed` dispatch (with Node 18 chunk-sliced JS
  fallback), and conditional RFC 3986 `!'()*` encoding in
  `src/stringify/encoder.ts`.
- Eliminated per-call options merging when options are omitted, `WeakSet` +
  closure cycle tracking, and intermediate `parts[]` array copies in
  `src/stringify/stringify.ts`, adding inline 2/3-key sorting, direct
  flat-object string accumulation, hoisted array format prefixes, and
  `indexOf`-based aggregate separator encoding (2.4×–7.4× faster than `qs`,
  2.05× faster than native `URLSearchParams` on simple objects).
- Added frozen default options, single-pass `&` scanning with linear `=`
  tracking and early `parameterLimit` validation (when using the default
  decoder), slice-based `parseBracketKey`, iterative `setNestedValue` with safe
  `BigInt` cursor fallback when float64 numeric increment stalls, single-pass
  `postProcessArrays` (skipping redundant sorts for canonical `< 10`-digit
  array indices per ECMAScript `OrdinaryOwnPropertyKeys`), and first-character
  numeric guards in `parseType`.

### Added

- Added parser limits for parameter count, input length, and finite nesting depth.
- Added stringify cycle detection and a configurable maximum depth.
- Added prototype-pollution regression tests and deterministic generative round-trip tests.
- Added LPM lint, dependency hygiene, security audit, coverage, build, package smoke-test, and publish-check gates.
- Added 90% global coverage thresholds.
- Added CI verification for Node.js 18, 22, and 24 plus a dedicated release-quality job.

### Changed

- Query parsing now uses only `&` as the default parameter delimiter;
  `allowSemicolon: true` opts into legacy semicolon delimiters.
- Parameter-limit overflow now throws instead of silently truncating input.
- Parser and stringifier depth settings are capped at 100 so accepted options
  cannot trigger uncontrolled recursion.
- Benchmark comparison packages are pinned and required, and benchmark claims
  now use dated, reproducible results.
- Parser results and filtering utilities now use null-prototype dictionaries.
- Indexed sparse arrays are compacted in ascending numeric order.
- Package contents now include `.lpm/skills` without publishing unrelated `.lpm` state.
- Benchmark execution is deterministic and exits after one run.
- Updated Vitest and its coverage provider to 3.2.7, pinned the Node-18-compatible Vite 6 line, and removed benchmark-only comparison packages from the normal development install.

### Fixed

- Composed dot notation with bracket/index array paths in both directions.
- Made recursive public value types represent nested arrays supported at runtime.
- Removed large-array call-argument overflows during stringification.
- Applied `URLSearchParams` limits while iterating instead of after rebuilding
  the complete encoded input.
- Avoided rebuilding well-formed strings during encoding and cached aggregate
  separators per array.
- Blocked prototype pollution through parsed and filtered key paths.
- Preserved reserved characters and literal encoded syntax through parsing, stringification, and `URLSearchParams` conversion.
- Implemented all six advertised array parse formats and recursive nested-array post-processing.
- Made nested structures win deterministic scalar/nested collisions.
- Fixed aggregate arrays whose first values are skipped.
- Fixed query extraction when `?` occurs inside a fragment.
- Normalized lone UTF-16 surrogates before encoding.
- Added cycle and depth protection to recursive stringification.

## [1.0.0] - 2026-03-09

### Added

- **`parse(query, options?)`** — Parse query strings into objects with nested key support, array formats, type coercion
- **`stringify(query, options?)`** — Stringify objects to query strings with array format control, null/undefined handling
- **`extract(url)`** — Extract query string portion from a full URL
- **`parseUrl(url, options?)`** — Parse a full URL into `{ url, query }` components
- **`stringifyUrl({ url, query }, options?)`** — Reconstruct a URL from components
- **`toSearchParams(query)`** — Convert parsed query to native `URLSearchParams`
- **`fromSearchParams(params)`** — Convert `URLSearchParams` to parsed query object
- **`pick(query, keys)`** — Pick specific keys from a parsed query
- **`exclude(query, keys)`** — Exclude specific keys from a parsed query
- **Array formats** — `bracket` (`key[]`), `index` (`key[0]`), `comma`, `separator`, `repeat`, `bracket-separator`
- **Type coercion** — parse booleans, numbers, null automatically (opt-in)
- **Nested objects** — dot notation and bracket notation support
- Sub-path exports: `/parse`, `/stringify`, `/url`, `/compat`, `/utils`
- Full TypeScript types: `QueryValue`, `ParsedQuery`, `StringifiableQuery`, `ArrayFormat`, `ParseOptions`, `StringifyOptions`, `ParsedUrl`, `UrlComponents`
- Zero runtime dependencies
- ESM + CJS dual output with TypeScript declaration files
- Source maps for debugging
- 230 tests across parse, stringify, URL, compat, and utilities
