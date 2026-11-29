import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/** Remote Turso HTTP must not hang forever — desktop proxies leave fetch pending. */
const TURSO_FETCH_MS = 12_000;

function databaseUrl() {
  const url = (process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || "").trim();
  if (url) return url;
  if (process.env.VERCEL) {
    throw new Error("TURSO_DATABASE_URL is not set");
  }
  return "file:data/stash.db";
}

const globalForDb = globalThis as unknown as {
  stashClient?: ReturnType<typeof createClient>;
  stashClientUrl?: string;
};

function timedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const outer = init?.signal;
  if (outer) {
    if (outer.aborted) ctrl.abort(outer.reason);
    else outer.addEventListener("abort", () => ctrl.abort(outer.reason), { once: true });
  }
  const timer = setTimeout(() => ctrl.abort(), TURSO_FETCH_MS);
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

function client() {
  const url = databaseUrl();
  if (!globalForDb.stashClient || globalForDb.stashClientUrl !== url) {
    const remote = url.startsWith("libsql://") || url.startsWith("https://") || url.startsWith("http://");
    globalForDb.stashClient = createClient({
      url,
      authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
      ...(remote ? { fetch: timedFetch } : {}),
    });
    globalForDb.stashClientUrl = url;
  }
  return globalForDb.stashClient;
}

export function db() {
  return drizzle(client(), { schema });
}

export function raw() {
  return client();
}
