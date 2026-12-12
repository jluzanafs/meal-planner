import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

// Cheap cost for tests only. The production default is used by the app.
const TEST_COST = { N: 2 ** 4, r: 1, p: 1, keylen: 32 };

const PASSWORD = "correct horse battery";

describe("password hashing", () => {
  it("F1.AC13 stored password is a salted hash, not the password", async () => {
    const stored = await hashPassword(PASSWORD, { cost: TEST_COST });

    expect(stored).not.toContain(PASSWORD);
    expect(stored.startsWith("scrypt$16$1$1$")).toBe(true);

    const [, , , , saltText, hashText] = stored.split("$");
    expect(Buffer.from(saltText, "base64")).toHaveLength(16);
    expect(Buffer.from(hashText, "base64")).toHaveLength(32);
    expect(Buffer.from(hashText, "base64").toString("utf8")).not.toContain(PASSWORD);
  });

  it("F1.AC13 same password gives different hashes", async () => {
    const first = await hashPassword(PASSWORD, { cost: TEST_COST });
    const second = await hashPassword(PASSWORD, { cost: TEST_COST });

    expect(first).not.toBe(second);
    expect(await verifyPassword(PASSWORD, first)).toBe(true);
    expect(await verifyPassword(PASSWORD, second)).toBe(true);
  });

  it("F1.AC13 salt comes from the injected random source", async () => {
    const salt = Buffer.alloc(16, 7);
    const stored = await hashPassword(PASSWORD, {
      cost: TEST_COST,
      randomBytes: (size) => {
        expect(size).toBe(16);
        return salt;
      },
    });

    expect(stored.split("$")[4]).toBe(salt.toString("base64"));
  });

  it("F1.AC13 verify accepts the right password and rejects a wrong one", async () => {
    const stored = await hashPassword(PASSWORD, { cost: TEST_COST });

    expect(await verifyPassword(PASSWORD, stored)).toBe(true);
    expect(await verifyPassword("wrong password", stored)).toBe(false);
    expect(await verifyPassword(PASSWORD.toUpperCase(), stored)).toBe(false);
  });

  it("F1.AC13 verify returns false for a malformed stored value", async () => {
    const stored = await hashPassword(PASSWORD, { cost: TEST_COST });
    const [, n, r, p, salt, hash] = stored.split("$");
    const malformed = [
      "",
      "not-a-hash",
      `bcrypt$${n}$${r}$${p}$${salt}$${hash}`,
      `scrypt$${n}$${r}$${p}$${salt}`,
      `scrypt$15$${r}$${p}$${salt}$${hash}`,
      `scrypt$0$${r}$${p}$${salt}$${hash}`,
      `scrypt$${n}$0$${p}$${salt}$${hash}`,
      `scrypt$${n}$${r}$0$${salt}$${hash}`,
      `scrypt$${n}$${r}$${p}$!!!$${hash}`,
      `scrypt$${n}$${r}$${p}$${salt}$`,
      `scrypt$${n}$${r}$${p}$${salt}$${Buffer.alloc(4).toString("base64")}`,
    ];

    for (const value of malformed) {
      expect(await verifyPassword(PASSWORD, value)).toBe(false);
    }
  });
});
