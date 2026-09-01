# @lpm.dev/neo.query

`@lpm.dev/neo.query` parses and creates URL query strings, nested values, and
URL components in JavaScript runtimes.

## Features

- **Query conversion:** Parses query strings and creates them from typed object
  values.
- **Nested values:** Supports bracket notation, optional dot notation, and six
  array formats.
- **URL utilities:** Parses URLs, creates URLs, and converts `URLSearchParams`
  values.
- **Resource controls:** Limits input length, parameter count, parsing depth,
  and stringification depth.
- **TypeScript support:** The package includes recursive query types and options
  types.
- **Dependency surface:** The package has no runtime dependencies.

## Install

Install the package with LPM:

```bash
lpm install @lpm.dev/neo.query
```

## Quick start

```typescript
import { parse, parseUrl, stringify, stringifyUrl } from "@lpm.dev/neo.query";

parse("foo=bar&baz=qux");
// => { foo: "bar", baz: "qux" }

stringify({ foo: "bar", baz: "qux" });
// => "baz=qux&foo=bar"

parseUrl("https://example.com/path?foo=bar#section");
// => { url: "https://example.com/path", query: { foo: "bar" }, queryString: "foo=bar", hash: "#section" }

stringifyUrl({ url: "/users", query: { page: 2, limit: 20 } });
// => "/users?limit=20&page=2"
```

## API

### `parse(query, options?): ParsedQuery`

`parse()` converts a query string to a null-prototype query object.

```typescript
import { parse } from "@lpm.dev/neo.query";

parse("user[name]=Ada&user[active]=true", {
  parseBooleans: true,
});
// => { user: { name: "Ada", active: true } }

parse("user.name=Ada", { allowDots: true });
// => { user: { name: "Ada" } }

parse("tag=js&tag=ts&tag=node");
// => { tag: ["js", "ts", "node"] }
```

**Options**

| Option           | Type          | Default         | Description                                       |
| ---------------- | ------------- | --------------- | ------------------------------------------------- |
| `parseNumbers`   | `boolean`     | `false`         | Convert numeric strings to numbers.               |
| `parseBooleans`  | `boolean`     | `false`         | Convert `"true"` and `"false"` to booleans.       |
| `parseNulls`     | `boolean`     | `false`         | Convert `"null"` to `null`.                       |
| `allowDots`      | `boolean`     | `false`         | Treat dots as nested-path separators.             |
| `allowSemicolon` | `boolean`     | `false`         | Treat semicolons as legacy parameter delimiters.  |
| `arrayFormat`    | `ArrayFormat` | `"bracket"`     | Select the array syntax.                          |
| `arraySeparator` | `string`      | `","`           | Select the separator for aggregate array formats. |
| `depth`          | `number`      | `5`             | Set the maximum nesting depth from 0 through 100. |
| `parameterLimit` | `number`      | `1000`          | Set the parameter limit, or use `Infinity`.       |
| `maxInputLength` | `number`      | `100000`        | Set the input-length limit, or use `Infinity`.    |
| `decode`         | `boolean`     | `true`          | Decode URI components.                            |
| `decoder`        | `function`    | Package decoder | Provide a custom decoder.                         |

The function throws a `RangeError` for an invalid option or input beyond a
finite limit.

### `stringify(query, options?): string`

`stringify()` converts a `StringifiableQuery` object to a query string.

```typescript
import { stringify } from "@lpm.dev/neo.query";

stringify({ user: { name: "Ada", age: 30 } });
// => "user[age]=30&user[name]=Ada"

stringify({ items: ["a", "b", "c"] }, { arrayFormat: "index" });
// => "items[0]=a&items[1]=b&items[2]=c"

stringify({ z: "3", a: "1" }, { sort: false });
// => "z=3&a=1"
```

**Options**

| Option            | Type                  | Default         | Description                                                           |
| ----------------- | --------------------- | --------------- | --------------------------------------------------------------------- |
| `arrayFormat`     | `ArrayFormat`         | `"bracket"`     | Select the array syntax.                                              |
| `arraySeparator`  | `string`              | `","`           | Select the separator for aggregate array formats.                     |
| `allowDots`       | `boolean`             | `false`         | Use dots for nested paths.                                            |
| `skipNull`        | `boolean`             | `true`          | Omit `null` values.                                                   |
| `skipUndefined`   | `boolean`             | `true`          | Omit `undefined` values.                                              |
| `skipEmptyString` | `boolean`             | `false`         | Omit empty strings.                                                   |
| `encode`          | `boolean`             | `true`          | Encode URI components.                                                |
| `strict`          | `boolean`             | `true`          | Use strict RFC 3986 encoding.                                         |
| `encoder`         | `function`            | Package encoder | Provide a custom encoder.                                             |
| `sort`            | `boolean \| function` | `true`          | Sort keys alphabetically, retain order, or use a comparison function. |
| `maxDepth`        | `number`              | `20`            | Set the maximum nested depth from 0 through 100.                      |

The function throws a `TypeError` for a circular structure. It throws a
`RangeError` for invalid options or excessive depth.

### `parseUrl(url, options?): ParsedUrl`

`parseUrl()` separates a URL, query string, query object, and hash.

```typescript
import { parseUrl } from "@lpm.dev/neo.query";

parseUrl("https://example.com/path?foo=bar&baz=qux#section");
// => {
//   url: "https://example.com/path",
//   query: { foo: "bar", baz: "qux" },
//   queryString: "foo=bar&baz=qux",
//   hash: "#section"
// }
```

The function accepts the same options as `parse()`.

### `stringifyUrl(components, options?): string`

`stringifyUrl()` creates a URL and merges a query object with an existing query
string.

```typescript
import { stringifyUrl } from "@lpm.dev/neo.query";

stringifyUrl({
  url: "/search?q=test",
  query: { page: 2 },
  hash: "results",
});
// => "/search?q=test&page=2#results"
```

| Component | Type                 | Default  | Description                               |
| --------- | -------------------- | -------- | ----------------------------------------- |
| `url`     | `string`             | Required | Base URL, with or without a query string. |
| `query`   | `StringifiableQuery` | `{}`     | Query values to append.                   |
| `hash`    | `string`             | `""`     | Hash with or without `#`.                 |

The second argument accepts the same options as `stringify()`.

### `toSearchParams(query, options?): URLSearchParams`

`toSearchParams()` converts a query object to a native `URLSearchParams`
instance.

```typescript
import { toSearchParams } from "@lpm.dev/neo.query";

const parameters = toSearchParams({
  user: { name: "Ada", age: 30 },
  tags: ["javascript", "typescript"],
});

fetch(`/users?${parameters}`);
```

The function always encodes the generated query before it creates
`URLSearchParams`.

### `fromSearchParams(params, options?): ParsedQuery`

`fromSearchParams()` converts native `URLSearchParams` to a parsed query object.

```typescript
import { fromSearchParams } from "@lpm.dev/neo.query";

const parameters = new URLSearchParams("page=2&active=true");

fromSearchParams(parameters, {
  parseNumbers: true,
  parseBooleans: true,
});
// => { page: 2, active: true }
```

The function applies the parse limits while it rebuilds the query string.

### `pick(query, keys): ParsedQuery`

`pick()` copies the selected root or dot-path keys to a new query object.

```typescript
import { pick } from "@lpm.dev/neo.query";

pick(
  { user: { name: "Ada", age: 36, password: "secret" } },
  ["user.name", "user.age"],
);
// => { user: { name: "Ada", age: 36 } }
```

### `exclude(query, keys): ParsedQuery`

`exclude()` copies a query object and removes the selected root or dot-path
keys.

```typescript
import { exclude } from "@lpm.dev/neo.query";

exclude(
  { user: { name: "Ada", password: "secret" } },
  ["user.password"],
);
// => { user: { name: "Ada" } }
```

### `extract(url): string`

`extract()` returns the query text without the leading `?` or hash fragment.

```typescript
import { extract } from "@lpm.dev/neo.query";

extract("https://example.com/path?foo=bar#section");
// => "foo=bar"
```

## Array formats

The parser and stringifier support six array formats.

```typescript
import { stringify } from "@lpm.dev/neo.query";

const query = { items: ["a", "b", "c"] };

stringify(query, { arrayFormat: "bracket" });
// => "items[]=a&items[]=b&items[]=c"

stringify(query, { arrayFormat: "index" });
// => "items[0]=a&items[1]=b&items[2]=c"

stringify(query, { arrayFormat: "comma" });
// => "items=a,b,c"

stringify(query, { arrayFormat: "separator", arraySeparator: "|" });
// => "items=a|b|c"

stringify(query, { arrayFormat: "repeat" });
// => "items=a&items=b&items=c"

stringify(query, {
  arrayFormat: "bracket-separator",
  arraySeparator: "|",
});
// => "items[]=a|b|c"
```

An aggregate `arraySeparator` cannot be empty or contain `&` or `%`.

Sparse indexed input becomes a compact array in ascending index order. For
example, `items[0]=a&items[2]=c` becomes `{ items: ["a", "c"] }`.

## Behavior and limits

- Parsing accepts a query with or without a leading `?` or `#`.
- Parsing uses `&` as the parameter delimiter by default.
- Set `allowSemicolon: true` only for a protocol that treats `;` as a delimiter.
- Duplicate scalar keys become arrays.
- Nested structures take precedence over conflicting scalar values, independent
  of input order.
- Parsing rejects input beyond `parameterLimit` or `maxInputLength`. It does not
  truncate that input.
- Stringification replaces lone UTF-16 surrogates with the Unicode replacement
  character before encoding.
- Stringification sorts keys alphabetically by default.
- Stringification rejects circular structures.

Both `a=1&a[b]=2` and `a[b]=2&a=1` parse as `{ a: { b: "2" } }`.

## Security

The parser creates null-prototype records and ignores paths that contain
`__proto__`, `constructor`, or `prototype` segments.

Encoded brackets and dots remain literal key data. The parser identifies
structural syntax before it decodes the path segments.

`pick()` is suitable for an explicit allowlist. `exclude()` removes listed
paths, but the application remains responsible for a complete sensitive-field
list.

Custom encoders and decoders are trusted application code. When an application
processes untrusted query strings, set finite resource limits.

## TypeScript

The main entry exports the query types and options types.

```typescript
import { parse, stringify } from "@lpm.dev/neo.query";
import type {
  ArrayFormat,
  ParsedQuery,
  ParsedValue,
  ParseOptions,
  QueryValue,
  StringifiableQuery,
  StringifiableValue,
  StringifyOptions,
} from "@lpm.dev/neo.query";

const query: ParsedQuery = parse("foo=bar&baz=qux");
const options: StringifyOptions = { arrayFormat: "comma" };

stringify(query, options);
```

## Migration from `qs`

The package supports many common `qs` parse and stringify cases. It does not
implement every `qs` option or nested-query behavior.

```diff
- import qs from "qs";
- const parsed = qs.parse(queryString);
- const result = qs.stringify(value);
+ import { parse, stringify } from "@lpm.dev/neo.query";
+ const parsed = parse(queryString);
+ const result = stringify(value);
```

Replace the `skipNulls` option with `skipNull`. Run the application tests after
the migration.

## Migration from `query-string`

The package adds recursive nested-object behavior. The nested semantics are not
identical to `query-string`.

```diff
- import queryString from "query-string";
- const parsed = queryString.parse(input);
- const result = queryString.stringify(value);
+ import { parse, stringify } from "@lpm.dev/neo.query";
+ const parsed = parse(input);
+ const result = stringify(value);
```

Run the application tests after the migration.

## Performance

The repository measures flat, nested, array, encoding, large-input, and
resource-limit paths.

See [BENCHMARKS.md](./BENCHMARKS.md) for the environment, method, results, and
limits.

Run the benchmark suite:

```bash
lpm run bench
```

Benchmark results depend on the runtime, computer, options, and input data.

## Runtime support

- **Node.js:** 18 or later
- **Browsers:** Modern browsers with `URL` and `URLSearchParams`
- **Module formats:** ESM and CommonJS
- **TypeScript:** Recursive query types and declaration files

## Package entry points

| Import                         | Purpose                                    |
| ------------------------------ | ------------------------------------------ |
| `@lpm.dev/neo.query`           | Main API and types.                        |
| `@lpm.dev/neo.query/parse`     | Parser and parser helpers.                 |
| `@lpm.dev/neo.query/stringify` | Stringifier and encoder helpers.           |
| `@lpm.dev/neo.query/url`       | URL parse, create, and extraction helpers. |
| `@lpm.dev/neo.query/compat`    | `URLSearchParams` conversion helpers.      |
| `@lpm.dev/neo.query/utils`     | Selection and split helpers.               |

## License

MIT. See [LICENSE](./LICENSE).
