import { gzipSync, gunzipSync } from "node:zlib";
import { raw } from "./db";
import { id } from "./ids";

/** Keep three weeks of daily snapshots. */
export const BACKUP_KEEP = 21;

export const BACKUP_TABLES = [
  "venues",
  "users",
  "memberships",
  "brands",
  "lines",
  "flavors",
  "stock",
  "movements",
  "supplies",
  "supply_lines",
  "mixes",
  "shift_reports",
  "shift_staff",
  "shift_hookah_items",
  "stash_meta",
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];

export type BackupMeta = {
  id: string;
  createdAt: number;
  bytes: number;
  rows: number;
  source: string;
  note: string | null;
};

export type BackupPayload = {
  version: 1;
  createdAt: string;
  source: string;
  tables: Record<string, unknown[]>;
  counts: Record<string, number>;
};

async function ensureBackupTable() {
  await raw().execute(`
    CREATE TABLE IF NOT EXISTS stash_backups (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      bytes INTEGER NOT NULL,
      rows INTEGER NOT NULL,
      source TEXT NOT NULL,
      note TEXT,
      payload TEXT NOT NULL
    )
  `);
  await raw().execute(
    "CREATE INDEX IF NOT EXISTS stash_backups_created ON stash_backups(created_at)",
  );
}

async function readTable(name: BackupTable): Promise<unknown[]> {
  const result = await raw().execute(`SELECT * FROM ${name}`);
  return result.rows as unknown[];
}

export async function buildBackupPayload(source: string): Promise<BackupPayload> {
  const tables: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};
  for (const name of BACKUP_TABLES) {
    try {
      const rows = await readTable(name);
      tables[name] = rows;
      counts[name] = rows.length;
    } catch {
      tables[name] = [];
      counts[name] = 0;
    }
  }
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    source,
    tables,
    counts,
  };
}

export function encodeBackup(payload: BackupPayload): { body: Buffer; bytes: number; rows: number } {
  const json = Buffer.from(JSON.stringify(payload), "utf8");
  const body = gzipSync(json, { level: 9 });
  const rows = Object.values(payload.counts).reduce((sum, n) => sum + n, 0);
  return { body, bytes: body.length, rows };
}

export function decodeBackup(body: Buffer): BackupPayload {
  const json = gunzipSync(body).toString("utf8");
  return JSON.parse(json) as BackupPayload;
}

export async function createBackup(source: string, note?: string): Promise<BackupMeta> {
  await ensureBackupTable();
  const payload = await buildBackupPayload(source);
  const { body, bytes, rows } = encodeBackup(payload);
  const backupId = id("bak");
  const createdAt = Date.now();
  await raw().execute({
    sql: `INSERT INTO stash_backups (id, created_at, bytes, rows, source, note, payload)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [backupId, createdAt, bytes, rows, source, note ?? null, body.toString("base64")],
  });
  await pruneBackups(BACKUP_KEEP);
  return { id: backupId, createdAt, bytes, rows, source, note: note ?? null };
}

export async function pruneBackups(keep: number) {
  await ensureBackupTable();
  const listed = await raw().execute(
    "SELECT id FROM stash_backups ORDER BY created_at DESC",
  );
  const drop = listed.rows.slice(keep);
  for (const row of drop) {
    await raw().execute({
      sql: "DELETE FROM stash_backups WHERE id = ?",
      args: [String(row.id)],
    });
  }
}

export async function listBackups(limit = BACKUP_KEEP): Promise<BackupMeta[]> {
  await ensureBackupTable();
  const result = await raw().execute({
    sql: `SELECT id, created_at AS createdAt, bytes, rows, source, note
          FROM stash_backups
          ORDER BY created_at DESC
          LIMIT ?`,
    args: [limit],
  });
  return result.rows.map((row) => ({
    id: String(row.id),
    createdAt: Number(row.createdAt),
    bytes: Number(row.bytes),
    rows: Number(row.rows),
    source: String(row.source),
    note: row.note == null ? null : String(row.note),
  }));
}

export async function loadBackupBody(backupId: string): Promise<{ meta: BackupMeta; body: Buffer } | null> {
  await ensureBackupTable();
  const result = await raw().execute({
    sql: `SELECT id, created_at AS createdAt, bytes, rows, source, note, payload
          FROM stash_backups WHERE id = ? LIMIT 1`,
    args: [backupId],
  });
  const row = result.rows[0];
  if (!row) return null;
  return {
    meta: {
      id: String(row.id),
      createdAt: Number(row.createdAt),
      bytes: Number(row.bytes),
      rows: Number(row.rows),
      source: String(row.source),
      note: row.note == null ? null : String(row.note),
    },
    body: Buffer.from(String(row.payload), "base64"),
  };
}

export async function loadLatestBackupBody() {
  await ensureBackupTable();
  const result = await raw().execute(
    `SELECT id FROM stash_backups ORDER BY created_at DESC LIMIT 1`,
  );
  const latest = result.rows[0];
  if (!latest) return null;
  return loadBackupBody(String(latest.id));
}

export function backupFileName(meta: BackupMeta) {
  const when = new Date(meta.createdAt);
  const stamp = when
    .toLocaleString("sv-SE", { timeZone: "Europe/Moscow", hour12: false })
    .replace(/[\s:]/g, "-")
    .replace(",", "");
  return `aura-stash-${stamp}-msk.json.gz`;
}
