import { desc, eq } from "drizzle-orm";
import { specialMixes } from "@/data/mixes";
import { db, raw } from "./db";
import { id } from "./ids";
import {
  noteKey,
  noteNames,
  parseMixNotes,
  serializeMixNotes,
  type MixNote,
  type ShelfStockItem,
} from "./mix-notes";
import { mixes, type MixSource, type MixStatus } from "./schema";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Default bowl share when AI/auto picks notes without explicit grams. */
const DEFAULT_NOTE_GRAMS = 5;

const NAMES = [
  "Порог",
  "Комната",
  "Берег",
  "Даль",
  "Поле",
  "Север",
  "Кромка",
  "Дыхание",
  "Окно",
  "Полдень",
  "Тихий свет",
  "Внутренний двор",
];

const ZONES = [
  "Нейтральный сектор · вход",
  "Зелёный сектор",
  "Сине-фиолетовый сектор",
  "Солнечный сектор",
];

/** @deprecated Prefer ShelfStockItem — kept for type aliases in compose. */
export type ShelfFlavor = ShelfStockItem;

export type ComposedMix = {
  name: string;
  zone: string;
  character: string;
  profile: string;
  story: string;
  notes: MixNote[];
  source: MixSource;
};

export function parseNoteNames(raw: string): string[] {
  return noteNames(parseMixNotes(raw));
}

export { parseMixNotes, serializeMixNotes, type MixNote, type ShelfStockItem };

export async function shelfStock(venueId: string): Promise<ShelfStockItem[]> {
  const result = await raw().execute({
    sql: `
      SELECT f.id AS flavor_id, f.name AS name, f.pack_grams AS pack_grams,
             b.id AS brand_id, b.name AS brand, s.grams AS grams
      FROM stock s
      JOIN flavors f ON f.id = s.flavor_id
      JOIN brands b ON b.id = f.brand_id
      WHERE s.venue_id = ? AND s.grams > 0
      ORDER BY s.grams DESC, b.name COLLATE NOCASE, f.name COLLATE NOCASE
    `,
    args: [venueId],
  });
  const out: ShelfStockItem[] = [];
  for (const row of result.rows) {
    const flavorId = String(row.flavor_id ?? "").trim();
    const name = String(row.name ?? "").trim();
    if (!flavorId || !name) continue;
    out.push({
      flavorId,
      brandId: String(row.brand_id ?? ""),
      brand: String(row.brand ?? ""),
      name,
      packGrams: Number(row.pack_grams ?? 0) || 0,
      grams: Number(row.grams ?? 0) || 0,
    });
  }
  return out;
}

/** Unique-by-name view for AI compose (keeps richest stock row). */
export async function shelfFlavors(venueId: string): Promise<ShelfStockItem[]> {
  const all = await shelfStock(venueId);
  const byName = new Map<string, ShelfStockItem>();
  for (const item of all) {
    const key = item.name.toLowerCase();
    const current = byName.get(key);
    if (!current || item.grams > current.grams) byName.set(key, item);
  }
  return [...byName.values()].sort((a, b) => b.grams - a.grams || a.name.localeCompare(b.name, "ru"));
}

function takenNames(extra: string[]) {
  return new Set(
    [...specialMixes.map((mix) => mix.name), ...extra].map((name) => name.trim().toLowerCase()),
  );
}

function toNote(item: ShelfStockItem, grams = DEFAULT_NOTE_GRAMS): MixNote {
  return {
    flavorId: item.flavorId,
    name: item.name,
    brandName: item.brand,
    grams: Math.min(item.grams, Math.max(1, grams)),
  };
}

function shelfCompose(
  available: ShelfStockItem[],
  usedNames: string[],
  usedSets: Set<string>,
  index: number,
): ComposedMix {
  const width = Math.min(4, available.length >= 4 && index % 2 === 1 ? 4 : 3);
  let chosen: ShelfStockItem[] = [];
  for (let shift = 0; shift < available.length; shift += 1) {
    const start = (index + shift) % available.length;
    const slice = Array.from({ length: width }, (_, i) => available[(start + i) % available.length]);
    if (new Set(slice.map((n) => n.flavorId)).size < width) continue;
    if (usedSets.has(noteKey(slice.map((s) => toNote(s))))) continue;
    chosen = slice;
    break;
  }
  if (chosen.length === 0) {
    chosen = available.slice(0, width);
  }
  const notes = chosen.map((item) => toNote(item));
  const name = NAMES.find((candidate) => !usedNames.includes(candidate.toLowerCase())) ?? `Чаша ${index + 1}`;
  const [a, b, c, d] = notes.map((n) => n.name);
  const zone = ZONES[index % ZONES.length];
  const story = d
    ? `${a} держит низ, ${b} открывает середину, ${c} и ${d} остаются после. Не разгоняй — дай чаше самой дойти.`
    : `${a} держит, ${b} раскрывает, ${c} закрывает. Три ноты — и хватит. Не спеши.`;
  return {
    name,
    zone,
    character: "С полки · спокойно",
    profile: notes.map((n) => `${n.name} ${n.grams}г`).join(", "),
    story,
    notes,
    source: "shelf",
  };
}

function clip(value: string, max: number) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() : clean;
}

function matchShelf(note: string, available: ShelfStockItem[]) {
  const key = note.trim().toLowerCase();
  return available.find((item) => item.name.toLowerCase() === key) ?? null;
}

async function modelCompose(
  available: ShelfStockItem[],
  usedNames: string[],
): Promise<ComposedMix | null> {
  const key = process.env.AURA_AI_API_KEY?.trim();
  if (!key) return null;
  const examples = specialMixes.slice(0, 2).map((mix) => ({
    name: mix.name,
    zone: mix.zone,
    character: mix.character,
    profile: mix.profile,
    story: mix.story,
    notes: mix.notes.map((note) => note.name),
  }));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "grok-4",
        temperature: 0.7,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Ты собираешь один микс для кальянной HookahPlace Aura. Голос тихий, на «ты», без восклицаний и без рекламы. 2–3 коротких предложения. Верни JSON: name, zone, character, profile, story, notes. notes — массив из 3 или 4 строк, и каждая строка обязана быть точным именем из списка «на точке». Не выдумывай табак. Имя не должно повторять занятые.",
          },
          {
            role: "user",
            content: JSON.stringify({
              examples,
              takenNames: usedNames,
              onShelf: available.map((item) => ({
                name: item.name,
                brand: item.brand,
                grams: item.grams,
              })),
            }),
          },
        ],
      }),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const rawText = payload.choices?.[0]?.message?.content;
    if (!rawText) return null;
    const parsed = JSON.parse(rawText) as {
      name?: unknown;
      zone?: unknown;
      character?: unknown;
      profile?: unknown;
      story?: unknown;
      notes?: unknown;
    };
    if (!Array.isArray(parsed.notes)) return null;
    const matched = parsed.notes
      .map((note) => (typeof note === "string" ? matchShelf(note, available) : null))
      .filter((item): item is ShelfStockItem => Boolean(item));
    const uniqueIds = new Set<string>();
    const notes: MixNote[] = [];
    for (const item of matched) {
      if (uniqueIds.has(item.flavorId)) continue;
      uniqueIds.add(item.flavorId);
      notes.push(toNote(item));
    }
    if (notes.length < 3 || notes.length > 4) return null;
    const name = typeof parsed.name === "string" ? clip(parsed.name, 40) : "";
    const story = typeof parsed.story === "string" ? clip(parsed.story, 500) : "";
    if (!name || !story) return null;
    return {
      name,
      zone: typeof parsed.zone === "string" && parsed.zone.trim() ? clip(parsed.zone, 80) : ZONES[0],
      character:
        typeof parsed.character === "string" && parsed.character.trim()
          ? clip(parsed.character, 80)
          : "С полки",
      profile:
        typeof parsed.profile === "string" && parsed.profile.trim()
          ? clip(parsed.profile, 120)
          : notes.map((n) => `${n.name} ${n.grams}г`).join(", "),
      story,
      notes,
      source: "model",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function composeForVenue(venueId: string): Promise<ComposedMix> {
  const available = await shelfFlavors(venueId);
  if (available.length < 3) {
    throw new Error("На точке меньше трёх ароматов в наличии");
  }
  const existing = await db().query.mixes.findMany({ where: eq(mixes.venueId, venueId) });
  const usedNames = [...takenNames(existing.map((mix) => mix.name))];
  const usedSets = new Set(existing.map((mix) => noteKey(parseMixNotes(mix.notes))));
  const fromModel = await modelCompose(available, usedNames);
  if (fromModel && !usedNames.includes(fromModel.name.toLowerCase())) return fromModel;
  return shelfCompose(available, usedNames, usedSets, existing.length);
}

export async function saveMix(venueId: string, mix: ComposedMix, status: MixStatus) {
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
  return row;
}

/** Creates one mix when the venue asked for it and the last one is older than a week, or there is none yet. */
export async function maybeAutonomousMix(venue: { id: string; mixAuto: number; mixPublish: number }) {
  if (!venue.mixAuto) return null;
  const latest = await db().query.mixes.findFirst({
    where: eq(mixes.venueId, venue.id),
    orderBy: [desc(mixes.createdAt)],
  });
  if (latest && Date.now() - latest.createdAt.getTime() < WEEK_MS) return null;
  try {
    const composed = await composeForVenue(venue.id);
    if (composed.source !== "model") composed.source = "auto";
    return await saveMix(venue.id, composed, venue.mixPublish ? "menu" : "draft");
  } catch {
    return null;
  }
}

let lastSweep = 0;

export async function runAutonomousMixes(force = false) {
  if (!force && Date.now() - lastSweep < 60 * 60 * 1000) return { created: [] as string[] };
  lastSweep = Date.now();
  const list = await db().query.venues.findMany();
  const created: string[] = [];
  for (const venue of list) {
    const row = await maybeAutonomousMix(venue);
    if (row) created.push(venue.slug);
  }
  return { created };
}
