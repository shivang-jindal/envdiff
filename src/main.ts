import { appendFileSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { HELP, parseArgs, UsageError } from "./args.ts";
import { ConfigError, loadConfig } from "./config.ts";
import { parseEnv } from "./parse.ts";
import { compareExample, diffEnv } from "./diff.ts";
import { validateEnv } from "./validate.ts";
import { buildReport, formatJson, formatText } from "./report.ts";
import { formatSyncJson, formatSyncText, planSync } from "./sync.ts";
import type { FileIssue, FileProblem } from "./report.ts";
import type { ExampleReport } from "./diff.ts";

export interface MainDeps {
  readFile: (file: string) => string;
  writeFile: (file: string, text: string) => void;
  home: string;
  log: (line: string) => void;
  error: (line: string) => void;
}

export function main(argv: string[], overrides: Partial<MainDeps> = {}): number {
  const deps: MainDeps = {
    readFile: (file) => readFileSync(file, "utf8"),
    writeFile: (file, text) => appendFileSync(file, text),
    home: homedir(),
    log: (line) => console.log(line),
    error: (line) => console.error(line),
    ...overrides,
  };

  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      deps.error(`envdiff: ${error.message}`);
      deps.error("Try 'envdiff --help'.");
      return 2;
    }
    throw error;
  }

  if (options.help) {
    deps.log(HELP);
    return 0;
  }

  let config;
  try {
    config = loadConfig(deps.readFile, deps.home);
  } catch (error) {
    if (error instanceof ConfigError) {
      deps.error(`envdiff: ${error.message}`);
      return 2;
    }
    throw error;
  }

  // Precedence: an explicit flag beats the config file, which beats the default.
  const exampleFile = options.example ?? config.example;
  const ignore = new Set(options.ignore.length > 0 ? options.ignore : config.ignore);

  const [fileA, fileB] = options.files ?? ["", ""];

  let textA: string;
  let textB: string;
  try {
    textA = deps.readFile(fileA);
    textB = deps.readFile(fileB);
  } catch (error) {
    deps.error(`envdiff: cannot read file: ${(error as Error).message}`);
    return 2;
  }

  const a = parseEnv(textA, fileA);
  const b = parseEnv(textB, fileB);
  if (ignore.size > 0) {
    a.entries = a.entries.filter((entry) => !ignore.has(entry.key));
    b.entries = b.entries.filter((entry) => !ignore.has(entry.key));
  }
  const diff = diffEnv(a, b);

  if (options.sync) {
    const plan = planSync(a, b, textB);
    if (options.write && plan.missing.length > 0) {
      try {
        deps.writeFile(fileB, plan.block);
        plan.written = true;
      } catch (error) {
        deps.error(`envdiff: cannot write ${fileB}: ${(error as Error).message}`);
        return 2;
      }
    }
    deps.log(options.json ? formatSyncJson(plan) : formatSyncText(plan));
    return plan.missing.length === 0 || plan.written ? 0 : 1;
  }

  const problems: FileProblem[] = [
    ...a.problems.map((problem) => ({ file: fileA, ...problem })),
    ...b.problems.map((problem) => ({ file: fileB, ...problem })),
  ];
  const validation: FileIssue[] = [
    ...validateEnv(a).map((issue) => ({ file: fileA, ...issue })),
    ...validateEnv(b).map((issue) => ({ file: fileB, ...issue })),
  ];

  let example: ExampleReport | null = null;
  if (exampleFile) {
    try {
      example = compareExample(a, b, parseEnv(deps.readFile(exampleFile), exampleFile));
    } catch (error) {
      deps.error(`envdiff: cannot read ${exampleFile}: ${(error as Error).message}`);
      return 2;
    }
  }

  const report = buildReport({ a, b, diff, problems, validation, example });
  deps.log(options.json ? formatJson(report) : formatText(report));
  return report.clean ? 0 : 1;
}
