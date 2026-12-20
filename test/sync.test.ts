import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatSyncJson, formatSyncText, planSync } from "../src/sync.ts";
import { parseEnv } from "../src/parse.ts";

const SOURCE = ["# dev", "PORT=3000", "API_KEY=sk-dev-secret", "SMTP_HOST=mail.local", "API_KEY=sk-dev-secret"].join("\n");

function plan(sourceText = SOURCE, targetText = "PORT=8080\nDEBUG=true\n") {
  return planSync(parseEnv(sourceText, "dev.env"), parseEnv(targetText, "prod.env"), targetText);
}

describe("planSync", () => {
  it("collects the source keys the target lacks, in source order, without duplicates", () => {
    assert.deepEqual(plan().missing, ["API_KEY", "SMTP_HOST"]);
  });

  it("never copies values, only commented placeholder names", () => {
    const { block } = plan();
    assert.ok(!block.includes("sk-dev-secret"));
    assert.ok(!block.includes("mail.local"));
    assert.match(block, /^# envdiff: keys from dev\.env missing here/m);
    assert.match(block, /^# API_KEY=$/m);
    assert.match(block, /^# SMTP_HOST=$/m);
  });

  it("returns an empty block when the target already has every key", () => {
    const result = plan("A=1\n", "A=2\n");
    assert.deepEqual(result.missing, []);
    assert.equal(result.block, "");
  });

  it("starts the block cleanly for an empty target", () => {
    const { block } = plan("A=1\n", "");
    assert.ok(block.startsWith("# envdiff:"));
  });

  it("separates the block from content without a trailing newline", () => {
    const { block } = plan("A=1\n", "PORT=1");
    assert.ok(block.startsWith("\n\n# envdiff:"));
  });

  it("adds one blank line after a single trailing newline", () => {
    const { block } = plan("A=1\n", "PORT=1\n");
    assert.ok(block.startsWith("\n# envdiff:"));
  });

  it("does not add blank lines after an already blank line", () => {
    const { block } = plan("A=1\n", "PORT=1\n\n");
    assert.ok(block.startsWith("# envdiff:"));
  });

  it("keeps CRLF targets CRLF", () => {
    const { block } = plan("A=1\n", "PORT=1\r\n");
    assert.ok(block.includes("\r\n"));
    assert.ok(!/[^\r]\n/.test(block));
  });
});

describe("formatSyncText", () => {
  it("describes the dry run and says how to write", () => {
    const text = formatSyncText(plan());
    assert.match(text, /dev\.env -> prod\.env/);
    assert.match(text, /Would append 2 keys/);
    assert.match(text, /dry run, nothing written/);
    assert.match(text, /# API_KEY=/);
    assert.match(text, /--sync --write/);
  });

  it("describes a written sync", () => {
    const written = { ...plan(), written: true };
    const text = formatSyncText(written);
    assert.match(text, /Appended 2 keys/);
    assert.ok(!text.includes("--sync --write"));
  });

  it("says when there is nothing to do", () => {
    assert.match(formatSyncText(plan("A=1\n", "A=2\n")), /Nothing to sync/);
  });
});

describe("formatSyncJson", () => {
  it("serializes the plan without values", () => {
    const json = formatSyncJson(plan());
    const parsed = JSON.parse(json);
    assert.deepEqual(parsed.missing, ["API_KEY", "SMTP_HOST"]);
    assert.equal(parsed.written, false);
    assert.equal(parsed.source, "dev.env");
    assert.equal(parsed.target, "prod.env");
    assert.ok(!json.includes("sk-dev-secret"));
  });
});
