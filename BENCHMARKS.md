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

Some libraries do not implement the same semantics. In particular,
`query-string` does not recursively parse and stringify bracket-nested objects
like `neo.query` and `qs`. Treat those rows as cost references, not equivalent
feature comparisons. The native row in the simple-query case also includes the
explicit object materialization performed by the benchmark.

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
