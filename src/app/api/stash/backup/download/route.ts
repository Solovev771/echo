import { connection } from "next/server";
import { NextResponse } from "next/server";
import { apiUser, jsonError } from "@/stash/api";
import { backupFileName, loadBackupBody, loadLatestBackupBody } from "@/stash/backup";
import { ensureStash } from "@/stash/ensure";

function cronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret && request.headers.get("authorization") === `Bearer ${secret}`);
}

/** Download a stored snapshot (.json.gz). Admin session or CRON_SECRET. */
export async function GET(request: Request) {
  await connection();
  await ensureStash();

  if (!cronAuthorized(request)) {
    const auth = await apiUser("admin");
    if (!auth.ok) return auth.response;
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim();
  const packed = id ? await loadBackupBody(id) : await loadLatestBackupBody();
  if (!packed) return jsonError("Бэкап ещё не создан", 404);

  const filename = backupFileName(packed.meta);
  return new NextResponse(new Uint8Array(packed.body), {
    status: 200,
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Aura-Backup-Id": packed.meta.id,
      "X-Aura-Backup-Rows": String(packed.meta.rows),
      "X-Aura-Backup-Bytes": String(packed.meta.bytes),
    },
  });
}
