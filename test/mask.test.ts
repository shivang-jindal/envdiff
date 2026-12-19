import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSecret, maskValue } from "../src/mask.ts";

describe("maskValue", () => {
  it("leaves ordinary values alone", () => {
    assert.equal(maskValue("PORT", "3000"), "3000");
    assert.equal(maskValue("DATABASE_URL", "postgres://localhost/app"), "postgres://localhost/app");
  });

  it("masks keys that look secret", () => {
    const value = "sk-1234567890abcdef";
    const masked = maskValue("API_KEY", value);
    assert.ok(!masked.includes("1234567890abcdef"));
    assert.match(masked, new RegExp(`masked ${value.length} chars`));
  });

  it("keeps empty secrets empty", () => {
    assert.equal(maskValue("API_KEY", ""), "");
  });

  it("does not show a prefix for short secrets", () => {
    assert.equal(maskValue("TOKEN", "abc").startsWith("ab"), false);
    assert.match(maskValue("TOKEN", "abc"), /masked 3 chars/);
  });

  it("masks token-shaped values even under an innocent key", () => {
    for (const value of ["ghp_abcdefghijklmnop", "sk-live-123456789", "AKIAIOSFODNN7EXAMPLE", "eyJhbGciOiJIUzI1NiJ9"]) {
      assert.match(maskValue("SOME_VALUE", value), /masked/, value);
    }
  });

  it("does not treat AUTH_URL as a secret", () => {
    assert.equal(maskValue("AUTH_URL", "https://login.example.com"), "https://login.example.com");
    assert.equal(isSecret("AUTH_URL", "https://login.example.com"), false);
  });

  it("uses a stable hash so equal and unequal secrets can be told apart", () => {
    const a = maskValue("TOKEN", "same-value-1234");
    const b = maskValue("TOKEN", "same-value-1234");
    const c = maskValue("TOKEN", "other-value-5678");
    assert.equal(a, b);
    assert.notEqual(a, c);
  });
});
