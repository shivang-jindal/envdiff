import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { main } from "../src/main.ts";
import type { MainDeps } from "../src/main.ts";
import { configPath } from "../src/config.ts";

const fixture = (name: string): string => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

function harness(overrides: Partial<MainDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  // A throwaway home keeps the developer's real ~/.envdiffrc.json out of the tests.
  const home = mkdtempSync(path.join(tmpdir(), "envdiff-home-"));
  const deps: Partial<MainDeps> = { home, log: (line) => out.push(line), error: (line) => err.push(line), ...overrides };
  return { deps, home, out: () => out.join("\n"), err: () => err.join("\n") };
}

function envPair(a: string, b: string): { a: string; b: string } {
  const dir = mkdtempSync(path.join(tmpdir(), "envdiff-sync-"));
  const fileA = path.join(dir, "a.env");
  const fileB = path.join(dir, "b.env");
  writeFileSync(fileA, a);
  writeFileSync(fileB, b);
  return { a: fileA, b: fileB };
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

  it("applies the config file's example default", () => {
    const h = harness();
    writeFileSync(configPath(h.home), JSON.stringify({ example: fixture("example.env") }));
    assert.equal(main([fixture("dev.env"), fixture("prod.env")], h.deps), 1);
    assert.match(h.out(), /Example/);
    assert.match(h.out(), /SMTP_HOST/);
  });

  it("lets --example win over the config file", () => {
    const h = harness();
    writeFileSync(configPath(h.home), JSON.stringify({ example: "does-not-exist.env" }));
    assert.equal(main([fixture("dev.env"), fixture("prod.env"), "--example", fixture("example.env")], h.deps), 1);
    assert.match(h.out(), /SMTP_HOST/);
    assert.ok(!h.err().includes("does-not-exist.env"));
  });

  it("ignores keys from the config file", () => {
    const h = harness();
    writeFileSync(configPath(h.home), JSON.stringify({ ignore: ["PORT"] }));
    main([fixture("dev.env"), fixture("prod.env"), "--json"], h.deps);
    const report = JSON.parse(h.out());
    assert.equal(report.changed.length, 3);
    assert.ok(report.changed.every((change: { key: string }) => change.key !== "PORT"));
  });

  it("lets --ignore replace the config ignore list", () => {
    const h = harness();
    writeFileSync(configPath(h.home), JSON.stringify({ ignore: ["PORT"] }));
    main([fixture("dev.env"), fixture("prod.env"), "--json", "--ignore", "DEBUG"], h.deps);
    const changed = JSON.parse(h.out()).changed.map((change: { key: string }) => change.key);
    assert.ok(changed.includes("PORT"));
    assert.ok(!changed.includes("DEBUG"));
  });

  it("exits 2 on an invalid config file", () => {
    const h = harness();
    writeFileSync(configPath(h.home), "{broken");
    assert.equal(main([fixture("dev.env"), fixture("prod.env")], h.deps), 2);
    assert.match(h.err(), /not valid JSON/);
  });

  it("previews --sync without writing (dry run is the default)", () => {
    const files = envPair("PORT=3000\nAPI_KEY=sk-local-secret\n", "PORT=8080\n");
    const writes: Array<[string, string]> = [];
    const h = harness({ writeFile: (file, text) => writes.push([file, text]) });
    assert.equal(main([files.a, files.b, "--sync"], h.deps), 1);
    assert.match(h.out(), /Would append 1 key/);
    assert.match(h.out(), /# API_KEY=/);
    assert.equal(writes.length, 0);
  });

  it("appends the placeholders with --sync --write", () => {
    const files = envPair("PORT=3000\nAPI_KEY=sk-local-secret\n", "PORT=8080\n");
    const writes: Array<[string, string]> = [];
    const h = harness({ writeFile: (file, text) => writes.push([file, text]) });
    assert.equal(main([files.a, files.b, "--sync", "--write"], h.deps), 0);
    assert.equal(writes.length, 1);
    assert.equal(writes[0][0], files.b);
    assert.match(writes[0][1], /# API_KEY=/);
    assert.ok(!writes[0][1].includes("sk-local-secret"));
    assert.match(h.out(), /Appended 1 key/);
  });

  it("exits 0 from --sync when nothing is missing", () => {
    const files = envPair("PORT=3000\n", "PORT=8080\n");
    const h = harness();
    assert.equal(main([files.a, files.b, "--sync"], h.deps), 0);
    assert.match(h.out(), /Nothing to sync/);
  });

  it("emits the --sync plan as JSON", () => {
    const files = envPair("PORT=3000\nAPI_KEY=sk-local-secret\n", "PORT=8080\n");
    const h = harness();
    assert.equal(main([files.a, files.b, "--sync", "--json"], h.deps), 1);
    const report = JSON.parse(h.out());
    assert.deepEqual(report.missing, ["API_KEY"]);
    assert.equal(report.written, false);
    assert.ok(!h.out().includes("sk-local-secret"));
  });

  it("exits 2 when --sync --write cannot write", () => {
    const files = envPair("A=1\n", "");
    const h = harness({
      writeFile: () => {
        throw new Error("EACCES: permission denied");
      },
    });
    assert.equal(main([files.a, files.b, "--sync", "--write"], h.deps), 2);
    assert.match(h.err(), /cannot write/);
  });
});
