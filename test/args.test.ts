import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseArgs, UsageError } from "../src/args.ts";

describe("parseArgs", () => {
  it("takes exactly two files", () => {
    assert.deepEqual(parseArgs(["a.env", "b.env"]).files, ["a.env", "b.env"]);
  });

  it("takes --example with a value", () => {
    assert.equal(parseArgs(["a", "b", "--example", ".env.example"]).example, ".env.example");
  });

  it("takes --example=value", () => {
    assert.equal(parseArgs(["a", "b", "--example=.env.example"]).example, ".env.example");
  });

  it("takes --json anywhere", () => {
    assert.equal(parseArgs(["--json", "a", "b"]).json, true);
  });

  it("collects --ignore values, both forms and repeated", () => {
    assert.deepEqual(parseArgs(["a", "b"]).ignore, []);
    assert.deepEqual(parseArgs(["a", "b", "--ignore", "PATH", "--ignore=HOME"]).ignore, ["PATH", "HOME"]);
  });

  it("rejects --ignore without a key", () => {
    assert.throws(() => parseArgs(["a", "b", "--ignore"]), /needs a key/);
    assert.throws(() => parseArgs(["a", "b", "--ignore="]), /needs a key/);
  });

  it("rejects a single file", () => {
    assert.throws(() => parseArgs(["a.env"]), UsageError);
  });

  it("rejects three files", () => {
    assert.throws(() => parseArgs(["a", "b", "c"]), /unexpected argument: c/);
  });

  it("rejects --example without a value", () => {
    assert.throws(() => parseArgs(["a", "b", "--example"]), /needs a file path/);
  });

  it("takes --sync and --write", () => {
    const options = parseArgs(["a", "b", "--sync", "--write"]);
    assert.equal(options.sync, true);
    assert.equal(options.write, true);
    assert.equal(parseArgs(["a", "b"]).sync, false);
  });

  it("rejects --write without --sync", () => {
    assert.throws(() => parseArgs(["a", "b", "--write"]), /only makes sense with --sync/);
  });

  it("rejects unknown options", () => {
    assert.throws(() => parseArgs(["a", "b", "--wat"]), UsageError);
  });

  it("lets --help through without files", () => {
    assert.equal(parseArgs(["--help"]).help, true);
  });
});
