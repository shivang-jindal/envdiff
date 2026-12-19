export interface Options {
  files: [string, string] | null;
  example: string | null;
  json: boolean;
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
  envdiff a.env b.env [--example .env.example] [--json]

Arguments:
  a.env b.env        Two .env files to compare (for example yours and a teammate's)

Options:
  --example <file>   Also compare both files against a documented example file:
                     keys the example documents but a file lacks, and keys a file
                     has that the example does not document
  --json             Print a machine-readable report
  --help, -h         Show this help

Reports keys missing from one side, extra keys, changed values, duplicate keys,
malformed lines and suspicious values (empty, unquoted spaces, a *_URL that is
not a URL, a *_PORT that is not a port, a boolean flag that is not a boolean).
Secret-looking values are masked in every output mode.

Exit codes: 0 no differences, 1 differences or problems found, 2 usage or read
error.`;

export function parseArgs(argv: string[]): Options {
  const options: Options = { files: null, example: null, json: false, help: false };
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") {
      options.json = true;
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
  if (positional.length < 2) throw new UsageError("expected two .env files");
  if (positional.length > 2) throw new UsageError(`unexpected argument: ${positional[2]}`);
  options.files = [positional[0], positional[1]];
  return options;
}
