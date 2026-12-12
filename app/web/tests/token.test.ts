import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createSessionToken, hashSessionToken } from "@/lib/auth/token";

describe("session tokens", () => {
  it("F1.AC13 session token is stored only as its hash", () => {
    const token = createSessionToken(() => Buffer.alloc(32, 1));

    const stored = hashSessionToken(token);

    expect(stored).not.toBe(token);
    expect(stored).toMatch(/^[0-9a-f]{64}$/);
    expect(stored).toBe(createHash("sha256").update(token).digest("hex"));
    expect(hashSessionToken(token)).toBe(stored);
    expect(hashSessionToken(`${token}x`)).not.toBe(stored);
  });

  it("F1.AC13 session token is 32 random bytes in base64url", () => {
    const requested: number[] = [];
    const token = createSessionToken((size) => {
      requested.push(size);
      return Buffer.alloc(32, 255);
    });

    expect(requested).toEqual([32]);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(token).toHaveLength(43);
  });

  it("F1.AC13 session tokens from the default source differ", () => {
    expect(createSessionToken()).not.toBe(createSessionToken());
  });
});
