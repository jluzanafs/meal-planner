import pino from "pino";

// Fields whose values must never reach the log output (F1.R8, project-rules.md Logging).
export const REDACTED_FIELDS = [
  "password",
  "token",
  "cookie",
  "email",
  "householdName",
] as const;

export const REDACTION_CENSOR = "[Redacted]";

// Each field is redacted at the top level and one or two levels deep, so that
// for example { req: { body: { password } } } is covered.
export function redactionPaths(fields: readonly string[]): string[] {
  return fields.flatMap((field) => [field, `*.${field}`, `*.*.${field}`]);
}

// Builds a logger. Pass a destination stream in tests; the app uses stdout.
export function createLogger(destination?: pino.DestinationStream): pino.Logger {
  const options: pino.LoggerOptions = {
    level: "info",
    redact: {
      paths: redactionPaths(REDACTED_FIELDS),
      censor: REDACTION_CENSOR,
    },
  };
  return destination ? pino(options, destination) : pino(options);
}

export const logger = createLogger();
