// The guardian's PIN: 4–6 digits, stored only as a scrypt hash with its own salt. Entering and leaving the Kids area ask for it; wrong tries lock for minutes.
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from "node:crypto";

export const validPin = (pin: string) => /^\d{4,6}$/.test(pin) && !/^(\d)\1+$/.test(pin) && !["1234", "12345", "123456", "0123", "4321"].includes(pin);
export function hashPin(pin: string, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: scryptSync(pin, salt, 32).toString("hex") };
}
export function checkPin(pin: string, salt: string, hash: string): boolean {
  const a = Buffer.from(scryptSync(pin, salt, 32).toString("hex")), b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const MAX_TRIES = 5;
export const LOCK_MINUTES = 5;
/** After a wrong try: the new counter and, at the limit, until when the PIN is blocked. */
export function afterFailure(failed: number, now = new Date()) {
  const n = failed + 1;
  return n >= MAX_TRIES ? { failed: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) } : { failed: n, lockedUntil: null as Date | null };
}

// A kid session is a signed, short-lived token: it proves "a guardian unlocked Kids for this profile" and is accepted only by the Kids endpoints.
const secret = () => process.env.KIDS_TOKEN_SECRET || process.env.BILLING_SERVER_SECRET || "";
export function signKidToken(guardianId: string, profileId: string, ttlMin = 240, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ g: guardianId, p: profileId, e: now + ttlMin * 60_000 })).toString("base64url");
  return `${payload}.${createHmac("sha256", secret()).update(payload).digest("base64url")}`;
}
export function readKidToken(token: string, now = Date.now()): { guardianId: string; profileId: string } | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !secret()) return null;
  const want = createHmac("sha256", secret()).update(payload).digest("base64url");
  if (want.length !== sig.length || !timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try {
    const j = JSON.parse(Buffer.from(payload, "base64url").toString()) as { g: string; p: string; e: number };
    return j.e > now ? { guardianId: j.g, profileId: j.p } : null;
  } catch { return null; }
}
