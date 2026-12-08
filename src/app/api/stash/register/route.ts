import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { login, SESSION_COOKIE_OPTIONS, STASH_COOKIE } from "@/stash/auth";
import { db } from "@/stash/db";
import { ensureStash } from "@/stash/ensure";
import { id } from "@/stash/ids";
import { memberships, users, venues } from "@/stash/schema";
import { STAFF_PER_VENUE, seatBlock, staffCounts } from "@/stash/seats";

const bodySchema = z.object({
  name: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(100),
  venueSlug: z.string().trim().min(1).max(40),
});

export async function GET() {
  await ensureStash({ syncAccounts: false });
  const [venueRows, counts] = await Promise.all([
    db().query.venues.findMany(),
    staffCounts(),
  ]);
  return NextResponse.json({
    limit: STAFF_PER_VENUE,
    venues: venueRows.map((venue) => {
      const taken = counts.get(venue.id) ?? 0;
      return {
        slug: venue.slug,
        name: venue.name,
        address: venue.address,
        taken,
        open: taken < STAFF_PER_VENUE,
      };
    }),
  });
}

export async function POST(request: Request) {
  await ensureStash();
  const json = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Проверьте имя, email, точку и пароль (минимум 8 символов)" },
      { status: 400 },
    );
  }
  const { name, email, password, venueSlug } = parsed.data;
  const venue = await db().query.venues.findFirst({ where: eq(venues.slug, venueSlug) });
  if (!venue) return NextResponse.json({ error: "Такой точки нет" }, { status: 404 });

  const existing = await db().query.users.findFirst({ where: eq(users.email, email) });
  if (existing) return NextResponse.json({ error: "Такой email уже зарегистрирован" }, { status: 409 });

  const blocked = await seatBlock([venue.id]);
  if (blocked) return NextResponse.json({ error: blocked }, { status: 409 });

  const userId = id("usr");
  await db().insert(users).values({
    id: userId,
    email,
    name,
    passwordHash: await hash(password, 10),
    role: "staff",
    createdAt: new Date(),
  });
  await db().insert(memberships).values({ id: id("mem"), userId, venueId: venue.id });

  const result = await login(email, password);
  if (!result) {
    return NextResponse.json({ error: "Аккаунт создан, но войти не удалось" }, { status: 500 });
  }
  const response = NextResponse.json({ ok: true, user: { name: result.user.name, role: result.user.role } });
  response.cookies.set(STASH_COOKIE, result.token, SESSION_COOKIE_OPTIONS);
  return response;
}
