import { compare } from "bcryptjs";
import { eq } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { isEnvAdmin } from "./admins";
import { db } from "./db";
import { ensureStash, syncEnvAdmins } from "./ensure";
import {
  OWNER_EMAIL,
  OWNER_PASSWORD_EMAILS,
  OWNER_PASSWORD_HASH,
  OWNER_SESSIONS_VALID_AFTER,
} from "./owner";
import { users } from "./schema";

export const STASH_COOKIE = "aura_stash_session";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "staff";
};

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

function secret() {
  const value = process.env.STASH_SESSION_SECRET?.trim();
  if (!value) {
    throw new Error("STASH_SESSION_SECRET is not set");
  }
  return new TextEncoder().encode(value);
}

export async function signSessionToken(user: SessionUser) {
  await connection();
  return new SignJWT({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
}

export async function createSession(user: SessionUser) {
  const token = await signSessionToken(user);
  const jar = await cookies();
  jar.set(STASH_COOKIE, token, SESSION_COOKIE_OPTIONS);
}

export async function destroySession() {
  await connection();
  const jar = await cookies();
  jar.delete(STASH_COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  await connection();
  const jar = await cookies();
  const token = jar.get(STASH_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (
      typeof payload.id !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      (payload.role !== "admin" && payload.role !== "staff")
    ) {
      return null;
    }
    if (
      payload.email === OWNER_EMAIL &&
      (payload.iat ?? 0) < OWNER_SESSIONS_VALID_AFTER
    ) {
      return null;
    }
    return {
      id: payload.id,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

/** Phone keyboards and copy-paste add spaces or capitalise the first letter. */
function passwordVariants(password: string) {
  const trimmed = password.trim();
  const variants = new Set([password, trimmed]);
  if (trimmed) variants.add(trimmed[0].toLowerCase() + trimmed.slice(1));
  return [...variants].filter(Boolean);
}

async function matchesAny(password: string, hashes: string[]) {
  for (const candidate of passwordVariants(password)) {
    for (const h of hashes) {
      if (await compare(candidate, h)) return true;
    }
  }
  return false;
}

export async function login(rawEmail: string, password: string) {
  const email = rawEmail.toLowerCase().trim();
  await connection();
  await ensureStash();
  // Env admins must match Turso even when schema was already current
  // (warm ensureStash used to skip seed and left production on old hashes).
  // Only for env admin emails, so anonymous attempts do not trigger bcrypt work and writes.
  if (isEnvAdmin(email)) await syncEnvAdmins();
  const user = await db().query.users.findFirst({
    where: eq(users.email, email),
  });
  if (!user) return null;
  const ok = await matchesAny(
    password,
    OWNER_PASSWORD_EMAILS.includes(user.email)
      ? [user.passwordHash, OWNER_PASSWORD_HASH]
      : [user.passwordHash],
  );
  if (!ok) return null;
  const session: SessionUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role as "admin" | "staff",
  };
  const token = await signSessionToken(session);
  return { user: session, token };
}
