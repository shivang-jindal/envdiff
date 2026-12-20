# envdiff

Why does it work on their machine?

Because their `.env` has a key yours does not, your `PORT` is a string where
theirs is a number, or the same key is defined twice and the last line wins.
`envdiff` compares two `.env` files, validates the values, and masks anything
that looks like a secret - so you can paste the output into a chat without
leaking a token.

## Install

```sh
npm install -g envdiff
# or from the repo
node src/cli.ts a.env b.env
```

Requires Node 24 or newer.

## Usage

```
envdiff a.env b.env [--example .env.example] [--ignore KEY]... [--json]
```

| Option | Meaning |
| --- | --- |
| `--example <file>` | Also compare both files against a documented example: keys it documents but a file lacks, and keys a file has that it does not document. |
| `--ignore <KEY>` | Leave `KEY` out of the comparison. Repeatable. When given, it replaces the ignore list from the config file. |
| `--json` | Machine-readable report. |
| `--help`, `-h` | Show help. |

### Config file

`~/.envdiffrc.json` sets defaults so you do not retype the same flags:

```json
{
  "example": ".env.example",
  "ignore": ["PATH", "HOME", "npm_config_registry"]
}
```

Precedence is **flags > config file > built-in defaults**:

- `--example <file>` wins over `example` in the config; the config wins over
  no example at all.
- `--ignore KEY` (one or more) replaces the config's `ignore` list for that
  run; without the flag the config list applies.
- Unknown keys and wrong types are an error (exit 2), not silently ignored.
- Ignored keys are dropped from the comparison, duplicate detection and value
  validation. Malformed-line problems are still reported.

Exit codes: `0` no differences, `1` differences or problems found, `2` usage
or read error.

## What it reports

- **Missing / extra keys** between the two files, with line numbers.
- **Changed values** - the same key with different values (masked when secret).
- **Duplicate keys** inside one file, with every line number. Later lines win,
  which is what dotenv loaders do.
- **Malformed lines** - not `KEY=VALUE`, invalid key characters, unterminated
  quotes, text after a closing quote.
- **Suspicious values** - empty, unquoted spaces, a `*_URL` that is not a URL,
  a `*_PORT` that is not a port, a boolean flag that is not a boolean.
- **Example drift** - with `--example`, what is documented but missing and
  what exists but is undocumented.

## Secrets are masked

Keys matching `SECRET`, `TOKEN`, `PASSWORD`, `API_KEY`, `PRIVATE`,
`CREDENTIAL`, `AUTH`, `COOKIE`, `SESSION` (but not `AUTH_URL` and friends) and
values that look like tokens (`ghp_...`, `sk-...`, `AKIA...`, JWT `eyJ...`)
are printed as:

```
sk...[masked 21 chars, e635]
```

The short hash lets you tell whether two masked values are equal without
revealing either. The value itself never reaches the output.

## Example

```
$ envdiff dev.env prod.env --example .env.example

envdiff: dev.env <-> prod.env
  4 keys in dev.env, 5 keys in prod.env, 4 shared

Changed (4):
  API_KEY
    dev.env:4   sk...[masked 19 chars, c3ea]
    prod.env:3  sk...[masked 21 chars, e635]
  PORT
    dev.env:2   3000
    prod.env:1  8080

Only in prod.env (1):
  REDIS_URL = redis://cache:6379  (prod.env:5)

Example .env.example:
  documented but missing from both files: SMTP_HOST
  documented but missing from dev.env: REDIS_URL
```

## .env dialect

It follows the common dotenv rules: `export` prefixes, `#` comments, inline
comments after whitespace, single quotes literal, double quotes with `\n`,
`\t`, `\r`, `\"` and `\\` escapes, CRLF and a UTF-8 BOM. Variable expansion
(`$VAR`) is not performed - values are compared as written.

## Limits (honest ones)

- It compares files, not running processes: a key can be correct in the file
  and still be overridden by the shell or the deployment platform.
- Duplicate-key handling assumes "last one wins", the usual dotenv behavior;
  a loader configured differently may disagree.
- The URL / port / boolean checks are pattern heuristics based on key names.
  They flag suspicious values, not certain bugs.
- Secret detection is heuristic too: a secret under an innocent key with an
  unusual format can slip through the mask. Do not paste real production
  secrets anywhere you would not paste the raw file.
- Files are read whole; `.env` files are small by nature.

## Layout

```
src/
  args.ts      argument parsing and --help
  parse.ts     dotenv parser (quoted, exported, commented, CRLF, BOM)
  diff.ts      key diff and example comparison
  validate.ts  value checks by key shape
  mask.ts      secret masking with a stable short hash
  report.ts    text and JSON reports
  main.ts      orchestration
  cli.ts       entry point
test/          node:test suites and real fixture .env files
```

## Development

```sh
npm test
node src/cli.ts --help
```

## License

MIT
