import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEnv } from "../src/parse.ts";
import { validateEntry, validateEnv } from "../src/validate.ts";

function first(text: string) {
  return parseEnv(text, "x.env").entries[0];
}

describe("validateEntry", () => {
  it("flags an empty value", () => {
    assert.match(validateEntry(first("A=")).join(" "), /empty/);
  });

  it("flags unquoted spaces but not quoted ones", () => {
    assert.match(validateEntry(first("A=hello world")).join(" "), /spaces/);
    assert.deepEqual(validateEntry(first('A="hello world"')), []);
  });

  it("flags surrounding spaces that will be trimmed", () => {
    assert.match(validateEntry(first("A=  x  ")).join(" "), /surrounding spaces/);
  });

  it("checks URL-shaped keys", () => {
    assert.deepEqual(validateEntry(first("API_URL=https://x.dev")), []);
    assert.match(validateEntry(first("API_URL=x.dev")).join(" "), /not a URL/);
    assert.deepEqual(validateEntry(first("API_URL=")), ["value is empty"]);
    assert.deepEqual(validateEntry(first("CURL=plain")), []);
  });

  it("checks port-shaped keys", () => {
    assert.deepEqual(validateEntry(first("PORT=3000")), []);
    assert.match(validateEntry(first("PORT=abc")).join(" "), /not a port/);
    assert.match(validateEntry(first("PORT=70000")).join(" "), /not a port/);
    assert.deepEqual(validateEntry(first("EXPORT=report.txt")), []);
  });

  it("checks boolean-shaped keys", () => {
    assert.deepEqual(validateEntry(first("DEBUG=true")), []);
    assert.deepEqual(validateEntry(first("FEATURE_ENABLED=0")), []);
    assert.match(validateEntry(first("DEBUG=maybe")).join(" "), /not a boolean/);
    assert.deepEqual(validateEntry(first("LATEST=some text")).filter((message) => message.includes("boolean")), []);
  });

  it("says nothing about unrelated keys", () => {
    assert.deepEqual(validateEntry(first("NAME=Shivang")), []);
  });
});

describe("validateEnv", () => {
  it("keeps key and line for every issue", () => {
    const issues = validateEnv(parseEnv("# c\nPORT=nope\nAPI_URL=also-nope\n", "x.env"));
    assert.deepEqual(issues.map((issue) => [issue.key, issue.line]), [["PORT", 2], ["API_URL", 3]]);
  });
});
