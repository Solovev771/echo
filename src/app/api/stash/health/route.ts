import { connection } from "next/server";
import { NextResponse } from "next/server";
import { ensureStash, syncEnvAdmins } from "@/stash/ensure";
import { raw } from "@/stash/db";

/**
 * Public, non-secret diagnostics for “login does not work”.
 * Never returns emails, passwords, tokens, or hashes.
 */
export async function GET() {
  await connection();
  try {
    await ensureStash();
    await syncEnvAdmins();
    const adminsConfigured = Boolean(
      process.env.STASH_ADMIN_EMAIL?.trim() && process.env.STASH_ADMIN_PASSWORD?.trim(),
    );
    const admin2Configured = Boolean(
      process.env.STASH_ADMIN2_EMAIL?.trim() && process.env.STASH_ADMIN2_PASSWORD?.trim(),
    );
    const secretConfigured = Boolean(process.env.STASH_SESSION_SECRET?.trim());
    const tursoConfigured = Boolean(
      (process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || "").trim() &&
        !String(process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || "").startsWith("file:"),
    );

    const users = await raw().execute(
      "SELECT role, COUNT(*) AS n FROM users GROUP BY role",
    );
    const byRole: Record<string, number> = {};
    for (const row of users.rows) {
      byRole[String(row.role)] = Number(row.n ?? 0);
    }

    return NextResponse.json({
      ok: true,
      secretConfigured,
      tursoConfigured,
      adminsConfigured,
      admin2Configured,
      users: {
        admin: byRole.admin ?? 0,
        staff: byRole.staff ?? 0,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "error";
    const kind =
      /TURSO|LIBSQL|URL_INVALID/i.test(message)
        ? "database"
        : /STASH_SESSION_SECRET/i.test(message)
          ? "secret"
          : "unknown";
    return NextResponse.json({ ok: false, kind }, { status: 500 });
  }
}
