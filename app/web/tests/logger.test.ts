import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createLogger, REDACTION_CENSOR, redactionPaths } from "@/lib/logger";

// A fake destination: collects each written line in memory. No file, no stdout.
function fakeDestination() {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });
  return {
    stream,
    output: () => chunks.join(""),
    records: () =>
      chunks
        .join("")
        .split("\n")
        .filter((line) => line.length > 0)
        .map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}

const PASSWORD = "correct-horse-battery-staple";
const TOKEN = "tok_9f2c7a41e0b84d3ca1d6e5f7a8b9c0d1";
const COOKIE = "session=tok_9f2c7a41e0b84d3ca1d6e5f7a8b9c0d1; Path=/";
const EMAIL = "person.example@mail.invalid";
const HOUSEHOLD = "The Example Household";

describe("logger redaction", () => {
  it("F1.AC13 logger redacts password, token, cookie and email fields", () => {
    const dest = fakeDestination();
    const logger = createLogger(dest.stream);

    logger.info({
      event: "account.registered",
      password: PASSWORD,
      token: TOKEN,
      cookie: COOKIE,
      email: EMAIL,
      householdName: HOUSEHOLD,
    });

    const [record] = dest.records();
    expect(record.event).toBe("account.registered");
    expect(record.password).toBe(REDACTION_CENSOR);
    expect(record.token).toBe(REDACTION_CENSOR);
    expect(record.cookie).toBe(REDACTION_CENSOR);
    expect(record.email).toBe(REDACTION_CENSOR);
    expect(record.householdName).toBe(REDACTION_CENSOR);

    const output = dest.output();
    expect(output).not.toContain(PASSWORD);
    expect(output).not.toContain(TOKEN);
    expect(output).not.toContain(COOKIE);
    expect(output).not.toContain(EMAIL);
    expect(output).not.toContain(HOUSEHOLD);
  });

  it("F1.AC13 logger redacts sensitive fields nested one and two levels deep", () => {
    const dest = fakeDestination();
    const logger = createLogger(dest.stream);

    logger.info({
      event: "login.failed",
      form: { email: EMAIL, password: PASSWORD },
      req: { body: { password: PASSWORD }, headers: { cookie: COOKIE } },
    });

    const output = dest.output();
    expect(output).not.toContain(PASSWORD);
    expect(output).not.toContain(EMAIL);
    expect(output).not.toContain(COOKIE);
    expect(output).toContain("login.failed");
  });

  it("F1.AC13 logger keeps fields that are not sensitive", () => {
    const dest = fakeDestination();
    const logger = createLogger(dest.stream);

    logger.warn({ event: "session.expired", accountCount: 1 });

    const [record] = dest.records();
    expect(record.event).toBe("session.expired");
    expect(record.accountCount).toBe(1);
    expect(record.level).toBe(40);
  });

  it("F1.AC13 redaction paths cover each sensitive field at three depths", () => {
    const paths = redactionPaths(["password"]);
    expect(paths).toEqual(["password", "*.password", "*.*.password"]);
  });
});
