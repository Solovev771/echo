import { and, eq } from "drizzle-orm";
import type { SessionUser } from "./auth";
import { db } from "./db";
import { id } from "./ids";
import { shelfStock, type ComposedMix } from "./mix-ai";
import { parseMixNotes, serializeMixNotes, type MixNote } from "./mix-notes";
import { applyStockChange } from "./movements";
import { flavors, mixes, type MixStatus } from "./schema";

const MAX_LINES = 8;
const MAX_GRAMS_PER_LINE = 100;
const MIN_GRAMS_PER_LINE = 1;

export type MixLineInput = { flavorId: string; grams: number };

export async function resolveMixNotes(
  venueId: string,
  lines: MixLineInput[],
): Promise<{ ok: true; notes: MixNote[] } | { ok: false; error: string }> {
  if (lines.length < 1) return { ok: false, error: "Добавьте хотя бы одну позицию со склада" };
  if (lines.length > MAX_LINES) return { ok: false, error: `Не больше ${MAX_LINES} позиций` };

  const seen = new Set<string>();
  const stock = await shelfStock(venueId);
  const byId = new Map(stock.map((s) => [s.flavorId, s]));
  const notes: MixNote[] = [];

  for (const line of lines) {
    const flavorId = line.flavorId?.trim();
    if (!flavorId) return { ok: false, error: "Выберите аромат со склада" };
    if (seen.has(flavorId)) return { ok: false, error: "Одна позиция не должна повторяться" };
    seen.add(flavorId);

    const grams = Math.round(Number(line.grams));
    if (!Number.isFinite(grams) || grams < MIN_GRAMS_PER_LINE || grams > MAX_GRAMS_PER_LINE) {
      return { ok: false, error: `Граммовка: от ${MIN_GRAMS_PER_LINE} до ${MAX_GRAMS_PER_LINE} г` };
    }

    const onShelf = byId.get(flavorId);
    if (!onShelf) {
      const flavor = await db().query.flavors.findFirst({ where: eq(flavors.id, flavorId) });
      return {
        ok: false,
        error: flavor ? `«${flavor.name}» нет в остатках на точке` : "Позиция не найдена на складе",
      };
    }
    // Recipe amount is saved as target; sufficiency is checked when serving a bowl.
    notes.push({
      flavorId: onShelf.flavorId,
      name: onShelf.name,
      brandName: onShelf.brand,
      grams,
    });
  }

  return { ok: true, notes };
}

export function buildManualMix(
  name: string,
  notes: MixNote[],
  story?: string,
): ComposedMix {
  const cleanName = name.replace(/\s+/g, " ").trim().slice(0, 40);
  const profile = notes.map((n) => `${n.brandName ? `${n.brandName} · ` : ""}${n.name} ${n.grams}г`).join(", ");
  const autoStory =
    notes.length === 1
      ? `${notes[0].name} — ${notes[0].grams} г с полки.`
      : notes.map((n) => `${n.name} ${n.grams}г`).join(" · ") + ".";
  return {
    name: cleanName,
    zone: "Склад · ручной",
    character: "С полки · состав",
    profile: profile.slice(0, 160),
    story: (story?.trim() || autoStory).slice(0, 500),
    notes,
    source: "shelf",
  };
}

export async function createManualMix(
  venueId: string,
  name: string,
  lines: MixLineInput[],
  status: MixStatus,
  story?: string,
) {
  const resolved = await resolveMixNotes(venueId, lines);
  if (!resolved.ok) return resolved;
  const cleanName = name.replace(/\s+/g, " ").trim();
  if (!cleanName) return { ok: false as const, error: "Укажите название микса" };

  const existing = await db().query.mixes.findMany({ where: eq(mixes.venueId, venueId) });
  if (existing.some((m) => m.name.trim().toLowerCase() === cleanName.toLowerCase())) {
    return { ok: false as const, error: "Микс с таким именем уже есть" };
  }

  const mix = buildManualMix(cleanName, resolved.notes, story);
  const row = {
    id: id("mx"),
    venueId,
    name: mix.name,
    zone: mix.zone,
    character: mix.character,
    profile: mix.profile,
    story: mix.story,
    notes: serializeMixNotes(mix.notes),
    status,
    source: mix.source,
    createdAt: new Date(),
  };
  await db().insert(mixes).values(row);
  return { ok: true as const, row };
}

export async function updateManualMix(
  venueId: string,
  mixId: string,
  name: string,
  lines: MixLineInput[],
  story?: string,
) {
  const row = await db().query.mixes.findFirst({
    where: and(eq(mixes.id, mixId), eq(mixes.venueId, venueId)),
  });
  if (!row) return { ok: false as const, error: "Микс не найден" };
  if (row.status === "menu") {
    return { ok: false as const, error: "Сначала снимите микс с меню, потом правьте состав" };
  }

  const resolved = await resolveMixNotes(venueId, lines);
  if (!resolved.ok) return resolved;
  const cleanName = name.replace(/\s+/g, " ").trim();
  if (!cleanName) return { ok: false as const, error: "Укажите название микса" };

  const clash = await db().query.mixes.findMany({ where: eq(mixes.venueId, venueId) });
  if (clash.some((m) => m.id !== mixId && m.name.trim().toLowerCase() === cleanName.toLowerCase())) {
    return { ok: false as const, error: "Микс с таким именем уже есть" };
  }

  const mix = buildManualMix(cleanName, resolved.notes, story ?? row.story);
  await db()
    .update(mixes)
    .set({
      name: mix.name,
      zone: mix.zone,
      character: mix.character,
      profile: mix.profile,
      story: mix.story,
      notes: serializeMixNotes(mix.notes),
      source: "shelf",
    })
    .where(eq(mixes.id, mixId));

  return { ok: true as const };
}

/**
 * Deducts each composition line from venue stock (one bowl).
 * Skips lines without flavorId; fails if a required line lacks stock.
 */
export async function serveMixBowl(
  venueId: string,
  mixId: string,
  user: SessionUser,
): Promise<{ ok: true; deducted: { flavorId: string; grams: number; after: number }[] } | { ok: false; error: string }> {
  const row = await db().query.mixes.findFirst({
    where: and(eq(mixes.id, mixId), eq(mixes.venueId, venueId)),
  });
  if (!row) return { ok: false, error: "Микс не найден" };

  const notes = parseMixNotes(row.notes).filter((n) => n.flavorId && n.grams > 0);
  if (notes.length === 0) {
    return { ok: false, error: "У микса нет состава со склада — укажите позиции и граммы" };
  }

  const stock = await shelfStock(venueId);
  const byId = new Map(stock.map((s) => [s.flavorId, s]));
  for (const note of notes) {
    const have = byId.get(note.flavorId!);
    if (!have || have.grams < note.grams) {
      return {
        ok: false,
        error: `Не хватает «${note.brandName ? `${note.brandName} · ` : ""}${note.name}»: нужно ${note.grams} г`,
      };
    }
  }

  const deducted: { flavorId: string; grams: number; after: number }[] = [];
  const noteLabel = `Микс «${row.name}»`;
  for (const note of notes) {
    const shelf = byId.get(note.flavorId!)!;
    const result = await applyStockChange({
      venueId,
      flavor: { id: shelf.flavorId, name: shelf.name, brandId: shelf.brandId },
      user,
      deltaGrams: -note.grams,
      note: noteLabel,
    });
    deducted.push({ flavorId: shelf.flavorId, grams: note.grams, after: result.after });
  }

  return { ok: true, deducted };
}
