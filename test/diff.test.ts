import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareExample, diffEnv } from "../src/diff.ts";
import { parseEnv } from "../src/parse.ts";

function pair(a: string, b: string) {
  return diffEnv(parseEnv(a, "a.env"), parseEnv(b, "b.env"));
}

describe("diffEnv", () => {
  it("finds keys missing from b", () => {
    const diff = pair("A=1\nB=2\n", "B=2\n");
    assert.deepEqual(diff.missing.map((ref) => ref.key), ["A"]);
    assert.equal(diff.missing[0].line, 1);
  });

  it("finds keys only in b", () => {
    const diff = pair("A=1\n", "A=1\nC=3\n");
    assert.deepEqual(diff.extra.map((ref) => [ref.key, ref.line]), [["C", 2]]);
  });

  it("finds changed values", () => {
    const diff = pair("A=1\n", "A=2\n");
    assert.equal(diff.changed.length, 1);
    assert.equal(diff.changed[0].key, "A");
    assert.equal(diff.changed[0].a.value, "1");
    assert.equal(diff.changed[0].b.value, "2");
  });

  it("finds nothing between identical files", () => {
    const diff = pair("A=1\nB=2\n", "A=1\nB=2\n");
    assert.deepEqual([diff.missing, diff.extra, diff.changed, diff.duplicates], [[], [], [], []]);
    assert.equal(diff.shared, 2);
  });

  it("compares the last value of a duplicated key", () => {
    const diff = pair("A=1\nA=2\n", "A=2\n");
    assert.equal(diff.changed.length, 0);
    assert.equal(diff.duplicates.length, 1);
    assert.deepEqual(diff.duplicates[0].lines, [1, 2]);
  });

  it("reports duplicates in both files", () => {
    const diff = pair("A=1\nA=2\n", "B=1\nB=2\n");
    assert.deepEqual(diff.duplicates.map((duplicate) => [duplicate.file, duplicate.key]), [["a.env", "A"], ["b.env", "B"]]);
  });

  it("sorts keys for stable output", () => {
    const diff = pair("Z=1\nA=2\nM=3\n", "");
    assert.deepEqual(diff.missing.map((ref) => ref.key), ["A", "M", "Z"]);
  });
});

describe("compareExample", () => {
  it("reports documented keys missing from one or both files", () => {
    const a = parseEnv("A=1\n", "a.env");
    const b = parseEnv("A=1\nB=2\n", "b.env");
    const example = parseEnv("A=\nB=\nC=\n", ".env.example");
    const report = compareExample(a, b, example);
    assert.deepEqual(report.missingFromBoth, ["C"]);
    assert.deepEqual(report.missingFromA, ["B"]);
    assert.deepEqual(report.missingFromB, []);
    assert.deepEqual(report.undocumented, []);
  });

  it("reports undocumented keys", () => {
    const a = parseEnv("A=1\nEXTRA=2\n", "a.env");
    const b = parseEnv("A=1\n", "b.env");
    const report = compareExample(a, b, parseEnv("A=\n", ".env.example"));
    assert.deepEqual(report.undocumented, ["EXTRA"]);
  });
});
