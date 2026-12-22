# Performance Benchmarks

The benchmark suite measures `@lpm.dev/neo.query` against pinned versions of
`qs`, `query-string`, and the native `URLSearchParams` implementation. Missing
comparison packages make the benchmark task fail instead of silently skipping
results.

## Run the suite

```bash
lpm install --frozen-lockfile
lpm run bench
```

Run one benchmark file with:

```bash
lpm exec vitest bench --run test/benchmarks/parse.bench.ts
lpm exec vitest bench --run test/benchmarks/stringify.bench.ts
```

Vitest prints operations per second, latency percentiles, relative margin of
error, and sample count. Results vary with the Node.js release, CPU, power
state, and background load. Re-run the suite in the target environment before
making a performance decision.

## Checked-in coverage

The parse benchmarks cover:

- simple, nested, array, typed, large, empty, and edge-case query strings;
- 1,000-item bracket arrays;
- `URLSearchParams` conversion at the accepted parameter limit; and
- early rejection of oversized `URLSearchParams` input at entry 1,001.

The stringify benchmarks cover:

- simple, nested, array, complex, large, sorted, and nullable objects;
- bracket and comma arrays at 1,000, 10,000, and 100,000 items;
- aggregate values that contain their separator;
- well-formed ASCII and Unicode strings; and
- malformed-surrogate repair.

The focused parse benchmark also covers plain values, custom decoders, legacy
semicolon separators, typed comma arrays, and malformed escapes. It consumes
each result so the benchmark includes materialization of the parsed object.

Some libraries do not implement the same semantics. In particular,
`query-string` does not recursively parse and stringify bracket-nested objects
like `neo.query` and `qs`. Treat those rows as cost references, not equivalent
feature comparisons. The native row in the simple-query case also includes the
explicit object materialization performed by the benchmark.

## Stringify & Parser Optimization: December 22, 2026

Environment: Apple silicon macOS (arm64), Node.js 24.22.1, Vitest 3.2.7
(`--no-file-parallelism --maxWorkers=1`). Baseline: commit `0528c5d` (already
including the September 2026 parser fast paths). Candidate: working tree with
encoder, stringifier, and single-pass parser optimizations.

### Stringify benchmarks (`test/benchmarks/stringify.bench.ts`)

| Workload | neo.query (`0528c5d`) | neo.query (after) | qs 6.16.0 | query-string 9.5.0 | URLSearchParams | Result vs qs |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Simple objects (3 flat pairs) | 1,497,548 | **6,962,129** | 2,216,007 | 1,509,638 | 3,399,574 | **3.14× faster** (2.05× vs native) |
| Nested objects (bracket) | 838,794 | **2,726,498** | 627,146 | 3,435,685* | — | **4.35× faster** |
| Arrays (bracket format)† | 1,566,787 | **5,741,348** | 778,932 | 954,757 | — | **7.37× faster** (6.01× vs query-string) |
| Arrays (comma format)† | 1,443,329 | **4,914,160** | 778,932 | 954,757 | — | **6.31× faster** |
| Arrays (index format)† | 1,318,376 | **4,278,104** | 778,932 | 954,757 | — | **5.49× faster** |
| Complex real-world object | 461,309 | **1,490,018** | 433,825 | 522,904 | — | **3.43× faster** (2.85× vs query-string) |
| Objects in arrays | 396,024 | **1,958,977** | 383,852 | 1,140,525* | — | **5.10× faster** (1.72× vs query-string) |
| Large objects (100 props) | 35,875 | **113,556** | 43,188 | 41,159 | — | **2.63× faster** (2.76× vs query-string) |
| Key sorting (sorted) | 933,844 | **3,881,114** | 1,487,381 | — | — | **2.61× faster** |
| Key sorting (unsorted)‡ | 1,004,642 | **5,439,852** | 1,487,381 | — | — | **3.66× faster** (reference vs sorted qs) |
| Null/undefined filtering | 1,627,554 | **6,163,117** | 2,565,490 | — | — | **2.40× faster** |

*\*`query-string` does not recursively stringify nested objects (it emits `[object Object]`); compare `neo.query` against `qs` for equivalent recursive bracket serialization. †In `stringify.bench.ts`, the single `qs` array row uses `qs`'s default `indices` format while `query-string` uses its default repeat format. ‡The unsorted `neo.query` row is shown alongside `qs` with a `localeCompare` sort callback as measured in the suite; compare the sorted `neo.query` row (2.61×) for sorted-vs-sorted comparison.*

### Stringify scaling benchmarks

| Workload | `0528c5d` | After | Speedup |
| --- | ---: | ---: | ---: |
| Bracket array (1,000 items) | 8,058 ops/s | **34,744 ops/s** | **4.31×** |
| Comma array (1,000 items) | 9,938 ops/s | **36,705 ops/s** | **3.69×** |
| Bracket array (10,000 items) | 791 ops/s | **3,255 ops/s** | **4.11×** |
| Comma array (10,000 items) | 928 ops/s | **3,597 ops/s** | **3.88×** |
| Bracket array (100,000 items) | 13.74 ms | **4.05 ms** | **3.39×** |
| Comma array (100,000 items) | 11.63 ms | **3.45 ms** | **3.37×** |
| Comma array (10,000 items with commas) | 379 ops/s | **2,045 ops/s** | **5.40×** |
| Well-formed ASCII (1,000 chars) | 287,109 ops/s | **820,555 ops/s** | **2.86×** |
| Well-formed ASCII (10,000 chars) | 30,940 ops/s | **91,796 ops/s** | **2.97×** |
| Well-formed ASCII (100,000 chars) | 3,037 ops/s | **9,224 ops/s** | **3.04×** |
| Well-formed Unicode (40,000 UTF-16 units) | 2,593 ops/s | **2,879 ops/s** | **1.11×** |
| Malformed-surrogate repair (20,001 UTF-16 units) | 7,920 ops/s | **11,621 ops/s** | **1.47×** |

### Parse benchmarks (`test/benchmarks/parse.bench.ts`)

| Workload | neo.query (`0528c5d`) | neo.query (after) | qs 6.16.0 | query-string 9.5.0 | URLSearchParams | Result vs qs / query-string |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Simple (3 flat pairs) | 1,890,997 | **3,103,765** | 1,092,124 | 1,074,552 | 5,965,360 | **2.84× / 2.89× faster** |
| Nested objects (bracket) | 434,484 | **834,358** | 460,266 | 701,423* | — | **1.81× / 1.19× faster** |
| Arrays (5 bracket items) | 575,066 | **918,173** | 611,774 | 800,425 | — | **1.50× / 1.15× faster** |
| Large bracket arrays (1,000 items) | 2,911 | **5,161** | — | — | — | **1.77× faster vs `0528c5d`** |
| Complex real-world query | 352,137 | **539,062** | 280,249 | 328,162 | — | **1.92× / 1.64× faster** |
| Type parsing (numbers, booleans) | 1,074,323 | **1,641,219** | 665,083 | 640,330 | — | **2.47× / 2.56× faster** |
| Large query (100 flat params) | 52,362 | **83,043** | 27,774 | 30,019 | — | **2.99× / 2.77× faster** |
| Empty string | 7,099,045 | **35,225,132** | — | — | — | **4.96× faster vs `0528c5d`** |
| Single param (`foo=bar`) | 3,628,484 | **8,420,309** | — | — | — | **2.32× faster vs `0528c5d`** |
| No values (`foo&bar&baz`) | 1,832,447 | **3,442,382** | — | — | — | **1.88× faster vs `0528c5d`** |

*\*`query-string` keeps flat bracket keys rather than building nested objects; compare `neo.query` against `qs` for equivalent recursive bracket parsing.*

### Implemented optimizations & bundle sizes

- **Encoder fast paths (`src/stringify/encoder.ts`)**: Unrolled 4-char `Uint8Array(128)` unreserved ASCII checks skip `toWellFormedString`, `encodeURIComponent`, and `.replace(/[!'()*]/g, ...)` for unreserved inputs; native `String.prototype.toWellFormed` is used when available (Node 20+, modern browsers) with a chunk-sliced JS fallback for Node 18; strict `!'()*` replacement runs only when those characters are present.
- **Stringifier fast paths (`src/stringify/stringify.ts`)**: Frozen default options singleton (with own-enumerable spread semantics preserved for explicit options); lazy array-stack cycle detection (zero `WeakSet` or per-container closure allocations); inline 2-key/3-key sorting; direct string accumulation for small flat objects (`<= 16` keys); single shared `parts[]` buffer for nested/array output with hoisted prefixes and `indexOf`-based multi-separator aggregate encoding.
- **Single-pass parser & iterative nested builder (`src/parse/parse.ts`, `src/parse/nested-parser.ts`, `src/parse/type-parser.ts`)**: Frozen default options singleton; single-pass `&` scanning with monotonic `nextEq` `=` tracking (strict $O(N)$ on valueless queries) and early `parameterLimit` pre-check when `floor((len + 1) / 2) > parameterLimit`; slice-based `parseBracketKey`; iterative `setNestedValue` with `BigInt` cursor fallback when float64 numeric increment stalls; single-pass `postProcessArrays` skipping numeric sorts for canonical `< 10`-digit array indices (guaranteed ascending by ECMAScript `OrdinaryOwnPropertyKeys`) and sorting longer indices by canonical base-10 string order; fast first-char guard in `parseType`.
- **Built artifact sizes (unminified `tsup` output, Node.js `zlib.gzipSync`)**: `dist/index.js` is 42,592 B raw / 8,952 B gzip, `dist/index.cjs` is 42,779 B raw / 8,996 B gzip, `dist/parse/index.js` is 19,642 B raw / 4,665 B gzip, and `dist/stringify/index.js` is 16,218 B raw / 3,585 B gzip.

## Parser optimization: September 22, 2026

The parser now uses native string search for single-character pair separators.
It stops at the configured scan limit. Unescaped strings skip URI decoding.
Flat queries also skip path arrays, the nested-array cursor map, and the final
object copy.

Nested queries retain array conversion. Custom decoders still run for every
accepted key and value. Input limits, decoder order, prototype protection,
duplicate values, and malformed-escape handling retain their existing behavior.

Environment: Apple M5 Pro, 48 GiB physical memory, arm64 macOS 27.0, Node.js
26.5.0, Vitest 3.2.7. Baseline: commit `35dd886`, package version `1.0.0`.
Candidate: the working tree with this optimization.

The same benchmark ran before and after the source changes with one worker.
Each case used a 100 ms warmup and at least 300 ms of measurement.
The table reports mean time per parse call from the first focused run.

| Query | Before | After | Speedup |
| --- | ---: | ---: | ---: |
| 3 flat pairs | 1.05 µs | 0.41 µs | 2.5× |
| 100 flat pairs | 42.1 µs | 14.8 µs | 2.9× |
| 1,000 flat pairs | 447 µs | 150 µs | 3.0× |
| 1,000 bracket-array items | 477 µs | 253 µs | 1.9× |
| Mixed flat and nested query | 3.25 µs | 2.01 µs | 1.6× |
| Encoded Unicode and plus signs | 1.36 µs | 0.73 µs | 1.9× |
| One plain value with 50,000 characters | 347 µs | 2.51 µs | 138× |

A repeat during the full benchmark suite measured 18.6 µs for 100 flat pairs
and 164 µs for 1,000 flat pairs. The bracket-array case took 283 µs.
These repeated results retain roughly 2–3× gains for flat queries and 1.7–1.9×
gains for bracket arrays.

The long plain value is a synthetic scaling case. Native search avoids a
JavaScript loop over every character, and the decoder avoids an unnecessary
conversion. Malformed escapes still use exception handling and showed little
improvement. These results do not predict whole-application performance.

Run the focused benchmark:

```bash
lpm exec vitest bench --run test/benchmarks/parse-throughput.bench.ts --pool=forks --maxWorkers=1 --minWorkers=1
```

For a baseline comparison, copy the same benchmark file into a separate
checkout at `35dd886`. Keep the runtime and dependencies identical.

[Recorded output](test/benchmarks/results/parse-throughput-2026-09-22.txt)
contains the before/after runs and the repeat. The package verification also
passes, including 311 tests,
coverage thresholds, lint, typechecks, build, and smoke tests for six public
entry points.

## Snapshot: 2026-08-31

Environment: Apple M5 Pro, arm64 macOS 26.5.2, Node.js 26.5.0, Vitest 3.2.7.
This is a dated reproducibility snapshot, not a general performance claim.

### Comparable simple operations

| Operation | neo.query | qs | query-string | URLSearchParams |
| --- | ---: | ---: | ---: | ---: |
| Parse 3 flat pairs | 840,946 ops/s | 821,043 ops/s | 896,283 ops/s | 5,930,895 ops/s |
| Stringify 3 flat pairs | 1,496,386 ops/s | 1,903,410 ops/s | 1,421,977 ops/s | 3,383,138 ops/s |

### Feature and scaling checks

| Operation | Result |
| --- | ---: |
| Parse 100 flat parameters | 17,444 ops/s |
| Parse 1,000 bracket-array items | 1,830 ops/s |
| Stringify 100,000 bracket-array items | 14.14 ms mean |
| Stringify 100,000 comma-array items | 11.48 ms mean |
| Stringify a 100,000-character ASCII value | 0.287 ms mean |
| Convert 1,000 accepted URLSearchParams entries | 0.566 ms mean |
| Reject URLSearchParams input at entry 1,001 | 0.105 ms mean |

The unit suite separately verifies that a 150,000-item primitive array
stringifies without exceeding the JavaScript engine's call-argument limit.

## Interpreting results

- Compare equivalent output and enabled features.
- Prefer latency percentiles and margins of error over one peak value.
- Use the scaling cases to detect regressions across releases.
- Do not infer memory use from these benchmarks; the repository does not yet
  include a controlled memory-measurement harness.
- Do not reuse this snapshot after changing Node.js, dependencies, or core
  parsing and encoding logic without rerunning the suite.
