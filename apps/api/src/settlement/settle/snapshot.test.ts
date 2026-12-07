import { describe, expect, it } from "vitest";
import { canonicalJson, safeName, sha256 } from "./snapshot";

describe("snapshot", () => {
  it("canonical JSON is key-order independent, so hashes are stable", () => {
    expect(sha256(canonicalJson({ b: 1, a: { d: 2, c: [3, { z: 1, y: 2 }] } }))).toBe(sha256(canonicalJson({ a: { c: [3, { y: 2, z: 1 }], d: 2 }, b: 1 })));
    expect(sha256(canonicalJson({ a: 1 }))).not.toBe(sha256(canonicalJson({ a: 2 })));
  });
  it("file-safe names", () => expect(safeName("gw14:clash:68-411")).toBe("gw14_clash_68-411"));
});
