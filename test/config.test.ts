import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { ConfigError, configPath, CONFIG_FILENAME, loadConfig, parseConfig } from "../src/config.ts";

function tempHome(): string {
  return mkdtempSync(path.join(tmpdir(), "envdiff-home-"));
}

describe("parseConfig", () => {
  it("returns defaults for an empty object", () => {
    assert.deepEqual(parseConfig("{}"), { example: null, ignore: [] });
  });

  it("parses example and ignore", () => {
    assert.deepEqual(parseConfig('{"example": ".env.example", "ignore": ["PATH", "HOME"]}'), {
      example: ".env.example",
      ignore: ["PATH", "HOME"],
    });
  });

  it("rejects invalid JSON", () => {
    assert.throws(() => parseConfig("{nope"), /is not valid JSON/);
  });

  it("rejects a non-object document", () => {
    assert.throws(() => parseConfig("[]"), /must contain a JSON object/);
    assert.throws(() => parseConfig("null"), /must contain a JSON object/);
  });

  it("rejects unknown keys instead of silently ignoring a typo", () => {
    assert.throws(() => parseConfig('{"ignor": ["PATH"]}'), /unknown key "ignor"/);
  });

  it("rejects wrong value types", () => {
    assert.throws(() => parseConfig('{"example": 42}'), /"example" must be a string/);
    assert.throws(() => parseConfig('{"ignore": "PATH"}'), /"ignore" must be an array of strings/);
    assert.throws(() => parseConfig('{"ignore": [1]}'), /"ignore" must be an array of strings/);
  });
});

describe("loadConfig", () => {
  it("uses the home directory and returns defaults when the file is missing", () => {
    const home = tempHome();
    assert.equal(configPath(home), path.join(home, CONFIG_FILENAME));
    assert.deepEqual(loadConfig((file) => readFileSync(file, "utf8"), home), { example: null, ignore: [] });
  });

  it("reads an existing config file", () => {
    const home = tempHome();
    writeFileSync(configPath(home), '{"ignore": ["PATH"]}');
    assert.deepEqual(loadConfig((file) => readFileSync(file, "utf8"), home), { example: null, ignore: ["PATH"] });
  });

  it("turns any other read error into a ConfigError", () => {
    const broken = (): string => {
      throw Object.assign(new Error("permission denied"), { code: "EACCES" });
    };
    assert.throws(() => loadConfig(broken, tempHome()), ConfigError);
  });
});
