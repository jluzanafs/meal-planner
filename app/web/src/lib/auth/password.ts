import {
  randomBytes as nodeRandomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(derivedKey);
    });
  });
}

// Production cost. Tests pass cheaper values through the options parameter.
export const PRODUCTION_SCRYPT_COST = {
  N: 2 ** 15,
  r: 8,
  p: 1,
  keylen: 64,
} as const;

export type ScryptCost = {
  N: number;
  r: number;
  p: number;
  keylen: number;
};

export type RandomBytesFn = (size: number) => Buffer;

export type PasswordOptions = {
  cost?: Partial<ScryptCost>;
  randomBytes?: RandomBytesFn;
};

const ALGORITHM = "scrypt";
const SALT_BYTES = 16;

// Limits used when reading a stored value, so a bad or hostile value cannot
// ask for unbounded memory or CPU.
const MAX_N = 2 ** 20;
const MAX_R = 32;
const MAX_P = 16;
const MIN_KEYLEN = 16;
const MAX_KEYLEN = 128;

function scryptMaxmem(cost: { N: number; r: number }): number {
  return 128 * cost.N * cost.r * 2;
}

function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value > 1 && (value & (value - 1)) === 0;
}

/**
 * Hashes a password with scrypt and a random salt.
 * Output: "scrypt$N$r$p$<salt base64>$<hash base64>". Everything needed to
 * verify the password later is in the string, so no separate column is needed.
 */
export async function hashPassword(
  password: string,
  options: PasswordOptions = {},
): Promise<string> {
  const cost: ScryptCost = { ...PRODUCTION_SCRYPT_COST, ...options.cost };
  const randomBytes = options.randomBytes ?? nodeRandomBytes;
  const salt = randomBytes(SALT_BYTES);
  const hash = await scryptAsync(password, salt, cost.keylen, {
    N: cost.N,
    r: cost.r,
    p: cost.p,
    maxmem: scryptMaxmem(cost),
  });
  return [
    ALGORITHM,
    cost.N,
    cost.r,
    cost.p,
    salt.toString("base64"),
    hash.toString("base64"),
  ].join("$");
}

type ParsedHash = {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
};

function parseCanonicalBase64(value: string): Buffer | null {
  if (value.length === 0) {
    return null;
  }
  const decoded = Buffer.from(value, "base64");
  return decoded.toString("base64") === value ? decoded : null;
}

function parseStoredHash(stored: string): ParsedHash | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== ALGORITHM) {
    return null;
  }
  const [, nText, rText, pText, saltText, hashText] = parts;
  const N = Number(nText);
  const r = Number(rText);
  const p = Number(pText);
  if (!isPowerOfTwo(N) || N > MAX_N) return null;
  if (!Number.isInteger(r) || r < 1 || r > MAX_R) return null;
  if (!Number.isInteger(p) || p < 1 || p > MAX_P) return null;

  const salt = parseCanonicalBase64(saltText);
  const hash = parseCanonicalBase64(hashText);
  if (salt === null || hash === null) return null;
  if (hash.length < MIN_KEYLEN || hash.length > MAX_KEYLEN) return null;

  return { N, r, p, salt, hash };
}

/**
 * Checks a password against a value from hashPassword. Uses the parameters
 * stored in the value and a constant-time comparison. Returns false for any
 * malformed stored value; it never throws on bad input.
 */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parsed = parseStoredHash(stored);
  if (parsed === null) {
    return false;
  }
  const derived = await scryptAsync(password, parsed.salt, parsed.hash.length, {
    N: parsed.N,
    r: parsed.r,
    p: parsed.p,
    maxmem: scryptMaxmem(parsed),
  });
  return timingSafeEqual(derived, parsed.hash);
}
