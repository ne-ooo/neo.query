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
