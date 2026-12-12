import { createHash, randomBytes as nodeRandomBytes } from "node:crypto";

export const SESSION_TOKEN_BYTES = 32;

export type RandomBytesFn = (size: number) => Buffer;

/**
 * Creates a session token: 32 random bytes, base64url encoded (43 characters).
 * The token goes only in the session cookie. Never log it.
 */
export function createSessionToken(
  randomBytesFn: RandomBytesFn = nodeRandomBytes,
): string {
  return randomBytesFn(SESSION_TOKEN_BYTES).toString("base64url");
}

/**
 * SHA-256 hex of a session token. Only this hash is stored in the session table.
 */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
