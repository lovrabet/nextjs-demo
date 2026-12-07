// Session token encryption: packages the user AK and related data into an encrypted JWT stored only in an HttpOnly cookie.
import "server-only";
import { createHash } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { z } from "zod";

// Cookie name and lifetime (8 hours).
export const SESSION_COOKIE = "lrb_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

// Session payload schema, which is also the trusted structure after decryption.
const payloadSchema = z.object({
  accessKey: z.string().min(1),
  displayName: z.string().trim().min(1).max(40),
});

export type Session = z.infer<typeof payloadSchema>;

// Configuration error (e.g. missing SESSION_SECRET): should be thrown rather than treated as unauthenticated.
export class SessionConfigurationError extends Error {}

// Derive a 256-bit symmetric key from SESSION_SECRET (A256GCM needs a fixed-length key).
function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new SessionConfigurationError("SESSION_SECRET must contain at least 32 characters");
  }
  return createHash("sha256").update(secret).digest();
}

// Encrypt the session: produce a JWE token with issued-at and expiry claims.
export async function sealSession(session: Session) {
  const value = payloadSchema.parse(session);
  return new EncryptJWT(value)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .encrypt(key());
}

// Decrypt the session: validate algorithms, required claims, and max token age; any failure means an invalid session.
export async function openSession(token: string): Promise<Session> {
  const { payload } = await jwtDecrypt(token, key(), {
    keyManagementAlgorithms: ["dir"],
    contentEncryptionAlgorithms: ["A256GCM"],
    requiredClaims: ["exp", "iat"],
    maxTokenAge: `${SESSION_TTL_SECONDS}s`,
  });
  return payloadSchema.parse(payload);
}
