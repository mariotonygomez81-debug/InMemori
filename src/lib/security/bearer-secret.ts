import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Constant-time comparison for a UTF-8 bearer token, after a safe length check. */
export function isValidBearerSecret(authorization: string | null, expected: string | undefined): boolean {
  if (!expected) return false;
  const prefix = "Bearer ";
  if (!authorization?.startsWith(prefix)) return false;
  const suppliedBytes = Buffer.from(authorization.slice(prefix.length), "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}
