# envdiff

Why does it work on their machine?

## What it solves

`.env` drift, the kind that produces "works on my machine" and nothing else:

- a key exists in their `.env` and not in yours, so a config is `undefined`
- `PORT` is a string where theirs is a number
- the same key is defined twice and the last line wins
- a value is empty, a `*_URL` is not a URL, a `*_PORT` is not a port

`envdiff` compares two `.env` files, validates the values, and masks anything
that looks like a secret - so you can paste the output into a chat without
leaking a token. `--sync` then drafts the missing keys into the target file as
commented placeholders.

## Before / after

Before - a deploy fails with `REDIS_URL is undefined`, and the two files look
identical at a glance:

```
$ envdiff dev.env prod.env
envdiff: dev.env <-> prod.env
  4 keys in dev.env, 5 keys in prod.env, 4 shared

Only in prod.env (1):
  REDIS_URL = redis://cache:6379  (prod.env:5)
```

After - the missing side is known, and the target gets a fill-in template:

```
$ envdiff prod.env dev.env --sync
envdiff: prod.env -> dev.env
Would append 1 key missing from dev.env (dry run, nothing written):
  # envdiff: keys from prod.env missing here - uncomment and fill in
  # REDIS_URL=
Rerun with --sync --write to append them.
```

```
$ envdiff prod.env dev.env --sync --write
envdiff: prod.env -> dev.env
Appended 1 key as commented placeholders to dev.env. Fill them in and uncomment when you need them.
```

The placeholder is commented out and empty, so `dev.env` behaves exactly as
before until a human fills it in - and no secret value is ever copied.

## When to use it

- "Works on my machine": compare your `.env` with a teammate's or with prod.
- Before onboarding someone: `envdiff .env.example .env --sync` shows what
  their local file is missing.
- A deploy broke after a config change and you suspect a typo, a duplicate
  key or a bad port.
- You want to share an env comparison in a chat or an issue without leaking
  tokens.
- CI wants a machine-readable check: `--json` with exit code 1 on drift.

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
envdiff a.env b.env --sync [--write] [--json]
```

| Option | Meaning |
| --- | --- |
| `--example <file>` | Also compare both files against a documented example: keys it documents but a file lacks, and keys a file has that it does not document. |
| `--ignore <KEY>` | Leave `KEY` out of the comparison. Repeatable. When given, it replaces the ignore list from the config file. |
| `--sync` | Instead of the diff, plan the keys in `a.env` that `b.env` lacks and print them as commented placeholders. Dry run by default. |
| `--write` | With `--sync`: actually append the placeholders to `b.env`. |
| `--json` | Machine-readable report (`--sync`: `{ source, target, missing, block, written }`). |
| `--help`, `-h` | Show help. |

`--sync` copies key **names**, never values: each placeholder is `# KEY=`
until you fill it in. The direction is `a.env` -> `b.env`, so
`envdiff .env.example .env --sync` drafts what `.env` is missing from the
example. Like every other output, the preview is masked-safe by construction -
there is nothing to mask because no value is ever printed.

Exit codes with `--sync`: `0` nothing missing (or written), `1` placeholders
pending in a dry run, `2` usage or I/O error.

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
or read error. With `--sync`: `0` nothing missing or written, `1` placeholders
pending in a dry run, `2` usage or I/O error.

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
  sync.ts      --sync plan: missing keys -> commented placeholders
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
