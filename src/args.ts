export interface Options {
  files: [string, string] | null;
  example: string | null;
  ignore: string[];
  json: boolean;
  sync: boolean;
  write: boolean;
  help: boolean;
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

export const HELP = `envdiff - why does it work on their machine?

Usage:
  envdiff a.env b.env [--example .env.example] [--ignore KEY]... [--json]
  envdiff a.env b.env --sync [--write] [--json]

Arguments:
  a.env b.env        Two .env files to compare (for example yours and a teammate's)

Options:
  --example <file>   Also compare both files against a documented example file:
                     keys the example documents but a file lacks, and keys a file
                     has that the example does not document
  --ignore <KEY>     Leave KEY out of the comparison. Repeatable. When given, it
                     replaces the ignore list from the config file
  --sync             Instead of the diff, plan the keys that exist in a.env but
                     not in b.env and print them as commented placeholders for
                     b.env. Dry run by default: nothing is written
  --write            With --sync: actually append the placeholders to b.env
  --json             Print a machine-readable report
  --help, -h         Show this help

Config:
  ~/.envdiffrc.json can set defaults: {"example": ".env.example", "ignore": ["PATH"]}
  Precedence: flags > config file > built-in defaults.

Reports keys missing from one side, extra keys, changed values, duplicate keys,
malformed lines and suspicious values (empty, unquoted spaces, a *_URL that is
not a URL, a *_PORT that is not a port, a boolean flag that is not a boolean).
Secret-looking values are masked in every output mode.

--sync copies only key NAMES, never values: each placeholder is commented out
("# KEY=") until you fill it in. a.env is the source, b.env the target, so
"envdiff .env.example .env --sync" drafts what .env is missing from the example.

Exit codes: 0 no differences (--sync: nothing to do, or written), 1 differences
or problems found (--sync: placeholders pending), 2 usage or read error.`;

export function parseArgs(argv: string[]): Options {
  const options: Options = { files: null, example: null, ignore: [], json: false, sync: false, write: false, help: false };
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") {
      options.json = true;
    } else if (arg === "--sync") {
      options.sync = true;
    } else if (arg === "--write") {
      options.write = true;
    } else if (arg === "--ignore") {
      const value = argv[++i];
      if (!value) throw new UsageError("--ignore needs a key");
      options.ignore.push(value);
    } else if (arg.startsWith("--ignore=")) {
      const value = arg.slice("--ignore=".length);
      if (!value) throw new UsageError("--ignore needs a key");
      options.ignore.push(value);
    } else if (arg === "--example") {
      const value = argv[++i];
      if (!value) throw new UsageError("--example needs a file path");
      options.example = value;
    } else if (arg.startsWith("--example=")) {
      options.example = arg.slice("--example=".length);
      if (!options.example) throw new UsageError("--example needs a file path");
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg.startsWith("-")) {
      throw new UsageError(`unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (options.help) return options;
  if (options.write && !options.sync) throw new UsageError("--write only makes sense with --sync");
  if (positional.length < 2) throw new UsageError("expected two .env files");
  if (positional.length > 2) throw new UsageError(`unexpected argument: ${positional[2]}`);
  options.files = [positional[0], positional[1]];
  return options;
}
