import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { main } from "../src/main.ts";
import type { MainDeps } from "../src/main.ts";

const fixture = (name: string): string => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

function harness(overrides: Partial<MainDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const deps: Partial<MainDeps> = { log: (line) => out.push(line), error: (line) => err.push(line), ...overrides };
  return { deps, out: () => out.join("\n"), err: () => err.join("\n") };
}

describe("main", () => {
  it("diffs two env files and exits 1", () => {
    const h = harness();
    assert.equal(main([fixture("dev.env"), fixture("prod.env")], h.deps), 1);
    const text = h.out();
    assert.match(text, /PORT/);
    assert.match(text, /Only in .*prod\.env/);
    assert.match(text, /REDIS_URL/);
    assert.match(text, /Changed/);
  });

  it("never prints a secret value", () => {
    const h = harness();
    main([fixture("dev.env"), fixture("prod.env")], h.deps);
    const text = h.out();
    assert.ok(!text.includes("sk-prod-abcdef-999999"));
    assert.ok(!text.includes("sk-dev-local-123456"));
    assert.match(text, /masked/);
  });

  it("exits 0 for identical files", () => {
    const h = harness();
    assert.equal(main([fixture("dev.env"), fixture("dev.env")], h.deps), 0);
    assert.match(h.out(), /No differences/);
  });

  it("prints valid JSON with --json", () => {
    const h = harness();
    main([fixture("dev.env"), fixture("prod.env"), "--json"], h.deps);
    const report = JSON.parse(h.out());
    assert.equal(report.clean, false);
    assert.equal(report.changed.length, 4);
    assert.equal(report.extra[0].key, "REDIS_URL");
    assert.ok(!h.out().includes("sk-prod-abcdef-999999"));
  });

  it("compares against an example file", () => {
    const h = harness();
    assert.equal(main([fixture("dev.env"), fixture("prod.env"), "--example", fixture("example.env")], h.deps), 1);
    const text = h.out();
    assert.match(text, /Example/);
    assert.match(text, /missing from both files: SMTP_HOST/);
  });

  it("reports suspicious values", () => {
    const h = harness();
    main([fixture("example.env"), fixture("dev.env")], h.deps);
    assert.match(h.out(), /Suspicious values/);
    assert.match(h.out(), /value is empty/);
  });

  it("exits 2 when a file cannot be read", () => {
    const h = harness();
    assert.equal(main(["does-not-exist.env", fixture("dev.env")], h.deps), 2);
    assert.match(h.err(), /cannot read file/);
  });

  it("exits 2 on usage errors", () => {
    const h = harness();
    assert.equal(main(["only-one.env"], h.deps), 2);
    assert.match(h.err(), /expected two \.env files/);
  });

  it("prints help and exits 0", () => {
    const h = harness();
    assert.equal(main(["--help"], h.deps), 0);
    assert.match(h.out(), /Usage:/);
  });
});
