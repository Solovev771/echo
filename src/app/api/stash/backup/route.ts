import { connection } from "next/server";
import { NextResponse } from "next/server";
import { apiUser, jsonError } from "@/stash/api";
import { createBackup, listBackups } from "@/stash/backup";
import { ensureStash } from "@/stash/ensure";

function cronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret && request.headers.get("authorization") === `Bearer ${secret}`) return true;
  // Vercel Cron sends this header on scheduled invocations.
  // Prefer CRON_SECRET when set; keep this so nightly runs work before the secret is added.
  return request.headers.get("x-vercel-cron") === "1";
}

/** Daily Vercel Cron, or admin «Сделать бэкап». */
export async function GET(request: Request) {
  await connection();
  await ensureStash();

  if (cronAuthorized(request)) {
    const meta = await createBackup("cron");
    return NextResponse.json({ ok: true, backup: meta });
  }

  const auth = await apiUser("admin");
  if (!auth.ok) return auth.response;
  const backups = await listBackups();
  return NextResponse.json({ ok: true, backups });
}

export async function POST(request: Request) {
  await connection();
  await ensureStash();

  if (cronAuthorized(request)) {
    const meta = await createBackup("cron");
    return NextResponse.json({ ok: true, backup: meta });
  }

  const auth = await apiUser("admin");
  if (!auth.ok) return auth.response;

  let note: string | undefined;
  try {
    const body = (await request.json()) as { note?: string };
    if (typeof body?.note === "string" && body.note.trim()) note = body.note.trim().slice(0, 120);
  } catch {
    /* empty body is fine */
  }

  const meta = await createBackup("manual", note);
  return NextResponse.json({ ok: true, backup: meta });
}
