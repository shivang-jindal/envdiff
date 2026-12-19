import type { ChangedKey, DuplicateKey, EnvDiff, ExampleReport, KeyRef } from "./diff.ts";
import { maskValue } from "./mask.ts";
import type { ParsedEnv } from "./parse.ts";

export interface FileProblem {
  file: string;
  line: number;
  message: string;
}

export interface FileIssue {
  file: string;
  line: number;
  key: string;
  message: string;
}

export interface Report {
  a: { file: string; keys: number };
  b: { file: string; keys: number };
  shared: number;
  missing: KeyRef[];
  extra: KeyRef[];
  changed: ChangedKey[];
  duplicates: DuplicateKey[];
  problems: FileProblem[];
  validation: FileIssue[];
  example: ExampleReport | null;
  clean: boolean;
}

export interface ReportInput {
  a: ParsedEnv;
  b: ParsedEnv;
  diff: EnvDiff;
  problems: FileProblem[];
  validation: FileIssue[];
  example: ExampleReport | null;
}

function uniqueKeys(parsed: ParsedEnv): number {
  return new Set(parsed.entries.map((entry) => entry.key)).size;
}

export function buildReport(input: ReportInput): Report {
  const maskRef = (ref: KeyRef): KeyRef => ({ ...ref, value: maskValue(ref.key, ref.value) });
  const missing = input.diff.missing.map(maskRef);
  const extra = input.diff.extra.map(maskRef);
  const changed = input.diff.changed.map((change) => ({ key: change.key, a: maskRef(change.a), b: maskRef(change.b) }));
  const duplicates = input.diff.duplicates;
  const example = input.example;

  const exampleClean =
    example === null ||
    (example.missingFromBoth.length === 0 && example.missingFromA.length === 0 && example.missingFromB.length === 0 && example.undocumented.length === 0);

  return {
    a: { file: input.a.file, keys: uniqueKeys(input.a) },
    b: { file: input.b.file, keys: uniqueKeys(input.b) },
    shared: input.diff.shared,
    missing,
    extra,
    changed,
    duplicates,
    problems: input.problems,
    validation: input.validation,
    example,
    clean:
      missing.length === 0 &&
      extra.length === 0 &&
      changed.length === 0 &&
      duplicates.length === 0 &&
      input.problems.length === 0 &&
      input.validation.length === 0 &&
      exampleClean,
  };
}

function section(lines: string[], title: string, items: string[]): void {
  if (items.length === 0) return;
  lines.push("", `${title}:`);
  lines.push(...items);
}

function formatRef(ref: KeyRef, file: string): string {
  const value = ref.value === "" ? "(empty)" : ref.value;
  return `  ${ref.key} = ${value}  (${file}:${ref.line})`;
}

export function formatText(report: Report): string {
  const lines: string[] = [];
  lines.push(`envdiff: ${report.a.file} <-> ${report.b.file}`);
  lines.push(`  ${report.a.keys} keys in ${report.a.file}, ${report.b.keys} keys in ${report.b.file}, ${report.shared} shared`);

  section(
    lines,
    `Changed (${report.changed.length})`,
    report.changed.flatMap((change) => [
      `  ${change.key}`,
      `    ${report.a.file}:${change.a.line}  ${change.a.value === "" ? "(empty)" : change.a.value}`,
      `    ${report.b.file}:${change.b.line}  ${change.b.value === "" ? "(empty)" : change.b.value}`,
    ]),
  );

  section(
    lines,
    `Only in ${report.a.file} (${report.missing.length})`,
    report.missing.map((ref) => formatRef(ref, report.a.file)),
  );
  section(
    lines,
    `Only in ${report.b.file} (${report.extra.length})`,
    report.extra.map((ref) => formatRef(ref, report.b.file)),
  );

  section(
    lines,
    `Duplicate keys (${report.duplicates.length})`,
    report.duplicates.map((duplicate) => `  ${duplicate.file}  ${duplicate.key}  lines ${duplicate.lines.join(", ")} (the last one wins)`),
  );

  section(
    lines,
    `Problems (${report.problems.length})`,
    report.problems.map((problem) => `  ${problem.file}:${problem.line}  ${problem.message}`),
  );

  section(
    lines,
    `Suspicious values (${report.validation.length})`,
    report.validation.map((issue) => `  ${issue.file}:${issue.line}  ${issue.key}: ${issue.message}`),
  );

  if (report.example) {
    const example = report.example;
    section(lines, `Example ${example.file}`, [
      ...(example.missingFromBoth.length > 0 ? [`  documented but missing from both files: ${example.missingFromBoth.join(", ")}`] : []),
      ...(example.missingFromA.length > 0 ? [`  documented but missing from ${report.a.file}: ${example.missingFromA.join(", ")}`] : []),
      ...(example.missingFromB.length > 0 ? [`  documented but missing from ${report.b.file}: ${example.missingFromB.join(", ")}`] : []),
      ...(example.undocumented.length > 0 ? [`  present but not documented: ${example.undocumented.join(", ")}`] : []),
    ]);
  }

  if (report.clean) lines.push("", "No differences.");
  return lines.join("\n");
}

export function formatJson(report: Report): string {
  return JSON.stringify(report, null, 2);
}
