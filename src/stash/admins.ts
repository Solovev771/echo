import { OWNER_EMAIL } from "./owner";

/** Admins configured via env vars or owner.ts; ensureStash re-creates them, so they cannot be deleted in the UI. */
export function envAdminEmails(): string[] {
  const emails = [process.env.STASH_ADMIN_EMAIL, process.env.STASH_ADMIN2_EMAIL, OWNER_EMAIL]
    .map((e) => e?.trim().toLowerCase())
    .filter((e): e is string => Boolean(e));
  return [...new Set(emails)];
}

export function isEnvAdmin(email: string) {
  return envAdminEmails().includes(email.trim().toLowerCase());
}
