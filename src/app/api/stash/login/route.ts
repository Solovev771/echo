import { NextResponse } from "next/server";
import { connection } from "next/server";
import { z } from "zod";
import {
  login,
  SESSION_COOKIE_OPTIONS,
  STASH_COOKIE,
} from "@/stash/auth";

export const maxDuration = 30;

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

function clientError(err: unknown) {
  const message = err instanceof Error ? err.message : "Ошибка сервера";
  if (message.includes("STASH_SESSION_SECRET")) {
    return {
      error: "Сервер не настроен: не задан STASH_SESSION_SECRET в Vercel",
      status: 500,
    };
  }
  if (/долго не отвечает|aborted|AbortError|timed?\s*out|timeout/i.test(message)) {
    return {
      error: "Сервер долго не отвечает. Обновите страницу или запасной вход.",
      status: 504,
    };
  }
  if (
    message.includes("TURSO_DATABASE_URL") ||
    message.includes("TURSO_AUTH_TOKEN") ||
    message.includes("URL_INVALID") ||
    message.includes("LIBSQL") ||
    /turso|libsql/i.test(message)
  ) {
    return {
      error: "Сервер не настроен: проверьте TURSO_DATABASE_URL и TURSO_AUTH_TOKEN в Vercel",
      status: 500,
    };
  }
  return { error: "Ошибка входа, попробуйте ещё раз", status: 500 };
}

function wantsHtml(request: Request) {
  const accept = request.headers.get("accept") || "";
  const type = request.headers.get("content-type") || "";
  return type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")
    ? true
    : accept.includes("text/html") && !accept.includes("application/json");
}

function loginRedirect(request: Request, path: string, cookie?: string) {
  const url = new URL(path, request.url);
  const response = NextResponse.redirect(url, 303);
  if (cookie) {
    response.cookies.set(STASH_COOKIE, cookie, SESSION_COOKIE_OPTIONS);
  }
  return response;
}

async function readCredentials(request: Request) {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const json = await request.json().catch(() => null);
    return bodySchema.safeParse(json);
  }
  const form = await request.formData().catch(() => null);
  if (!form) return bodySchema.safeParse(null);
  return bodySchema.safeParse({
    email: String(form.get("email") ?? ""),
    password: String(form.get("password") ?? ""),
  });
}

export async function POST(request: Request) {
  const html = wantsHtml(request);
  try {
    await connection();
    const parsed = await readCredentials(request);
    if (!parsed.success) {
      if (html) return loginRedirect(request, "/stash/login?e=1");
      return NextResponse.json({ error: "Проверьте email и пароль" }, { status: 400 });
    }
    const result = await login(parsed.data.email, parsed.data.password);
    if (!result) {
      if (html) return loginRedirect(request, "/stash/login?e=auth");
      return NextResponse.json({ error: "Неверный логин или пароль" }, { status: 401 });
    }
    // Staff go straight to personal reporting — skip /stash → /stash/my hop.
    const afterLogin = result.user.role === "staff" ? "/stash/my" : "/stash";
    if (html) return loginRedirect(request, afterLogin, result.token);
    const response = NextResponse.json({
      ok: true,
      user: { name: result.user.name, role: result.user.role },
      redirect: afterLogin,
    });
    response.cookies.set(STASH_COOKIE, result.token, SESSION_COOKIE_OPTIONS);
    return response;
  } catch (err) {
    console.error("[stash/login]", err instanceof Error ? err.message : err);
    const { error, status } = clientError(err);
    if (html) return loginRedirect(request, "/stash/login?e=server");
    return NextResponse.json({ error }, { status });
  }
}
