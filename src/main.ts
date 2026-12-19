import { readFileSync } from "node:fs";
import { HELP, parseArgs, UsageError } from "./args.ts";
import { parseEnv } from "./parse.ts";
import { compareExample, diffEnv } from "./diff.ts";
import { validateEnv } from "./validate.ts";
import { buildReport, formatJson, formatText } from "./report.ts";
import type { FileIssue, FileProblem } from "./report.ts";
import type { ExampleReport } from "./diff.ts";

export interface MainDeps {
  readFile: (file: string) => string;
  log: (line: string) => void;
  error: (line: string) => void;
}

export function main(argv: string[], overrides: Partial<MainDeps> = {}): number {
  const deps: MainDeps = {
    readFile: (file) => readFileSync(file, "utf8"),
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
  const diff = diffEnv(a, b);

  const problems: FileProblem[] = [
    ...a.problems.map((problem) => ({ file: fileA, ...problem })),
    ...b.problems.map((problem) => ({ file: fileB, ...problem })),
  ];
  const validation: FileIssue[] = [
    ...validateEnv(a).map((issue) => ({ file: fileA, ...issue })),
    ...validateEnv(b).map((issue) => ({ file: fileB, ...issue })),
  ];

  let example: ExampleReport | null = null;
  if (options.example) {
    try {
      example = compareExample(a, b, parseEnv(deps.readFile(options.example), options.example));
    } catch (error) {
      deps.error(`envdiff: cannot read ${options.example}: ${(error as Error).message}`);
      return 2;
    }
  }

  const report = buildReport({ a, b, diff, problems, validation, example });
  deps.log(options.json ? formatJson(report) : formatText(report));
  return report.clean ? 0 : 1;
}
