import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEnv } from "../src/parse.ts";

describe("parseEnv", () => {
  it("parses plain assignments", () => {
    const parsed = parseEnv("A=1\nB=hello\n", "x.env");
    assert.deepEqual(parsed.entries.map((entry) => [entry.key, entry.value]), [["A", "1"], ["B", "hello"]]);
    assert.deepEqual(parsed.problems, []);
  });

  it("skips blank lines and comments", () => {
    const parsed = parseEnv("\n# a comment\n   # indented comment\nA=1\n", "x.env");
    assert.equal(parsed.entries.length, 1);
  });

  it("strips an export prefix", () => {
    assert.equal(parseEnv("export A=1", "x.env").entries[0].key, "A");
  });

  it("unescapes double-quoted values", () => {
    const parsed = parseEnv('A="line1\\nline2\\t\\"quoted\\""', "x.env");
    assert.equal(parsed.entries[0].value, 'line1\nline2\t"quoted"');
  });

  it("keeps single-quoted values literal", () => {
    const parsed = parseEnv("A='a\\nb'", "x.env");
    assert.equal(parsed.entries[0].value, "a\\nb");
  });

  it("drops an inline comment after an unquoted value", () => {
    assert.equal(parseEnv("A=hello # not part of the value", "x.env").entries[0].value, "hello");
  });

  it("keeps a # that has no leading space", () => {
    assert.equal(parseEnv("A=http://x/#fragment", "x.env").entries[0].value, "http://x/#fragment");
  });

  it("trims surrounding whitespace but records the raw text", () => {
    const entry = parseEnv("A=  spaced  ", "x.env").entries[0];
    assert.equal(entry.value, "spaced");
    assert.equal(entry.rawValue, "  spaced  ");
  });

  it("handles CRLF and a BOM", () => {
    const parsed = parseEnv("\uFEFFA=1\r\nB=2\r\n", "x.env");
    assert.deepEqual(parsed.entries.map((entry) => entry.key), ["A", "B"]);
  });

  it("keeps empty values", () => {
    const entry = parseEnv("A=", "x.env").entries[0];
    assert.equal(entry.value, "");
    assert.equal(entry.quote, null);
  });

  it("records line numbers", () => {
    const parsed = parseEnv("# one\n\nA=1\nB=2\n", "x.env");
    assert.deepEqual(parsed.entries.map((entry) => entry.line), [3, 4]);
  });

  it("keeps every occurrence of a duplicate key", () => {
    const parsed = parseEnv("A=1\nB=2\nA=3\n", "x.env");
    assert.deepEqual(parsed.entries.filter((entry) => entry.key === "A").map((entry) => entry.value), ["1", "3"]);
  });

  it("reports a line that is not an assignment", () => {
    const parsed = parseEnv("just some text\nA=1\n", "x.env");
    assert.equal(parsed.problems.length, 1);
    assert.equal(parsed.problems[0].line, 1);
    assert.match(parsed.problems[0].message, /not a KEY=VALUE assignment/);
  });

  it("reports an invalid key but keeps the value", () => {
    const parsed = parseEnv("BAD-KEY=1\n", "x.env");
    assert.equal(parsed.problems.length, 1);
    assert.match(parsed.problems[0].message, /invalid key/);
    assert.equal(parsed.entries[0].value, "1");
  });

  it("reports an unterminated double quote", () => {
    const parsed = parseEnv('A="never closed\n', "x.env");
    assert.match(parsed.problems[0].message, /unterminated double quote/);
  });

  it("reports an unterminated single quote", () => {
    const parsed = parseEnv("A='never closed\n", "x.env");
    assert.match(parsed.problems[0].message, /unterminated single quote/);
  });

  it("reports text after a closing quote", () => {
    const parsed = parseEnv('A="x" junk\n', "x.env");
    assert.match(parsed.problems[0].message, /unexpected text after closing quote/);
  });

  it("reports an assignment without a key", () => {
    assert.match(parseEnv("=1\n", "x.env").problems[0].message, /no key/);
  });
});
