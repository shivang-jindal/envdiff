import type { ParsedEnv } from "./parse.ts";

export interface SyncPlan {
  source: string;
  target: string;
  /** Keys present in the source file and absent from the target, in source order. */
  missing: string[];
  /** Exact text to append to the target, "" when nothing is missing. */
  block: string;
  written: boolean;
}

/**
 * Plan the append of keys that exist in `source` but not in `target`.
 * Placeholders are commented out and empty, so the target behaves exactly as
 * before until a human fills them in - nothing secret is copied across.
 */
export function planSync(source: ParsedEnv, target: ParsedEnv, targetText: string): SyncPlan {
  const targetKeys = new Set(target.entries.map((entry) => entry.key));
  const seen = new Set<string>();
  const missing: string[] = [];
  for (const entry of source.entries) {
    if (targetKeys.has(entry.key) || seen.has(entry.key)) continue;
    seen.add(entry.key);
    missing.push(entry.key);
  }

  const eol = targetText.includes("\r\n") ? "\r\n" : "\n";
  const lead =
    targetText.length === 0 || targetText.endsWith(eol + eol) ? "" : targetText.endsWith(eol) ? eol : eol + eol;
  const block =
    missing.length === 0
      ? ""
      : [
          `${lead}# envdiff: keys from ${source.file} missing here - uncomment and fill in`,
          ...missing.map((key) => `# ${key}=`),
          "",
        ].join(eol);

  return { source: source.file, target: target.file, missing, block, written: false };
}

export function formatSyncText(plan: SyncPlan): string {
  const count = `${plan.missing.length} key${plan.missing.length === 1 ? "" : "s"}`;
  if (plan.missing.length === 0) {
    return `envdiff: ${plan.source} -> ${plan.target}\nNothing to sync: every key in ${plan.source} already exists in ${plan.target}.`;
  }
  if (plan.written) {
    return `envdiff: ${plan.source} -> ${plan.target}\nAppended ${count} as commented placeholders to ${plan.target}. Fill them in and uncomment when you need them.`;
  }
  const lines = [
    `envdiff: ${plan.source} -> ${plan.target}`,
    `Would append ${count} missing from ${plan.target} (dry run, nothing written):`,
    ...plan.block.split(/\r?\n/).filter(Boolean).map((line) => `  ${line}`),
    "Rerun with --sync --write to append them.",
  ];
  return lines.join("\n");
}

export function formatSyncJson(plan: SyncPlan): string {
  return JSON.stringify(plan, null, 2);
}
