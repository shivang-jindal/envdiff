import type { EnvEntry, ParsedEnv } from "./parse.ts";

export interface KeyRef {
  key: string;
  value: string;
  line: number;
}

export interface ChangedKey {
  key: string;
  a: KeyRef;
  b: KeyRef;
}

export interface DuplicateKey {
  file: string;
  key: string;
  lines: number[];
}

export interface EnvDiff {
  missing: KeyRef[];
  extra: KeyRef[];
  changed: ChangedKey[];
  duplicates: DuplicateKey[];
  shared: number;
}

export interface ExampleReport {
  file: string;
  missingFromBoth: string[];
  missingFromA: string[];
  missingFromB: string[];
  undocumented: string[];
}

/** Later lines win, which is what dotenv loaders do. */
export function lastByKey(entries: EnvEntry[]): Map<string, EnvEntry> {
  const map = new Map<string, EnvEntry>();
  for (const entry of entries) map.set(entry.key, entry);
  return map;
}

export function duplicateKeys(entries: EnvEntry[]): Array<{ key: string; lines: number[] }> {
  const groups = new Map<string, number[]>();
  for (const entry of entries) {
    const lines = groups.get(entry.key) ?? [];
    lines.push(entry.line);
    groups.set(entry.key, lines);
  }
  return [...groups.entries()]
    .filter(([, lines]) => lines.length > 1)
    .map(([key, lines]) => ({ key, lines }))
    .sort((x, y) => x.key.localeCompare(y.key));
}

function ref(entry: EnvEntry): KeyRef {
  return { key: entry.key, value: entry.value, line: entry.line };
}

export function diffEnv(a: ParsedEnv, b: ParsedEnv): EnvDiff {
  const mapA = lastByKey(a.entries);
  const mapB = lastByKey(b.entries);
  const keysA = [...mapA.keys()].sort();
  const keysB = [...mapB.keys()].sort();

  const missing = keysA.filter((key) => !mapB.has(key)).map((key) => ref(mapA.get(key)!));
  const extra = keysB.filter((key) => !mapA.has(key)).map((key) => ref(mapB.get(key)!));
  const changed = keysA
    .filter((key) => mapB.has(key) && mapA.get(key)!.value !== mapB.get(key)!.value)
    .map((key) => ({ key, a: ref(mapA.get(key)!), b: ref(mapB.get(key)!) }));
  const shared = keysA.filter((key) => mapB.has(key)).length;

  const duplicates: DuplicateKey[] = [
    ...duplicateKeys(a.entries).map((entry) => ({ file: a.file, ...entry })),
    ...duplicateKeys(b.entries).map((entry) => ({ file: b.file, ...entry })),
  ];

  return { missing, extra, changed, duplicates, shared };
}

export function compareExample(a: ParsedEnv, b: ParsedEnv, example: ParsedEnv): ExampleReport {
  const keysA = new Set(a.entries.map((entry) => entry.key));
  const keysB = new Set(b.entries.map((entry) => entry.key));
  const exampleKeys = new Set(example.entries.map((entry) => entry.key));
  const allKeys = new Set([...keysA, ...keysB]);
  const sorted = (set: Set<string>) => [...set].sort();

  return {
    file: example.file,
    missingFromBoth: sorted(exampleKeys).filter((key) => !keysA.has(key) && !keysB.has(key)),
    missingFromA: sorted(exampleKeys).filter((key) => !keysA.has(key) && keysB.has(key)),
    missingFromB: sorted(exampleKeys).filter((key) => keysA.has(key) && !keysB.has(key)),
    undocumented: sorted(allKeys).filter((key) => !exampleKeys.has(key)),
  };
}
