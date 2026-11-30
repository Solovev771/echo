import { compare, hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isEnvAdmin } from "@/stash/admins";
import { apiUser, jsonError, readBody } from "@/stash/api";
import { db } from "@/stash/db";
import { users } from "@/stash/schema";

export const maxDuration = 30;

const schema = z
  .object({
    currentPassword: z.string().min(1).max(100),
    newPassword: z.string().min(8).max(100),
    confirmPassword: z.string().min(8).max(100),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Пароли не совпадают",
    path: ["confirmPassword"],
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: "Новый пароль должен отличаться от текущего",
    path: ["newPassword"],
  });

/** Any signed-in user can change their own password (except env-bound admins). */
export async function POST(request: Request) {
  const auth = await apiUser();
  if (!auth.ok) return auth.response;
  const body = await readBody(request, schema, "Проверьте пароли (новый — минимум 8 символов)");
  if (!body.ok) return body.response;

  if (isEnvAdmin(auth.user.email)) {
    return jsonError("Пароль этого администратора задаётся в настройках Vercel", 409);
  }

  const row = await db().query.users.findFirst({ where: eq(users.id, auth.user.id) });
  if (!row) return jsonError("Пользователь не найден", 404);

  const matches = await compare(body.data.currentPassword, row.passwordHash);
  if (!matches) return jsonError("Текущий пароль неверный", 400);

  await db()
    .update(users)
    .set({ passwordHash: await hash(body.data.newPassword, 10) })
    .where(eq(users.id, row.id));

  return NextResponse.json({ ok: true });
}
