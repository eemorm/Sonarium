import { createHash, timingSafeEqual } from "node:crypto";

export function adminEnabled() {
  return (process.env.ADMIN_PASSWORD?.length ?? 0) >= 16;
}

export function authorized(header: string | null) {
  if (!adminEnabled() || !header?.startsWith("Basic ") || header.length > 4096) return false;
  const supplied = Buffer.from(header.slice(6), "base64");
  const expected = `${process.env.ADMIN_USERNAME || "archivist"}:${process.env.ADMIN_PASSWORD}`;
  return timingSafeEqual(createHash("sha256").update(supplied).digest(), createHash("sha256").update(expected).digest());
}
