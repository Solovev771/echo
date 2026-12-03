/** One tobacco line in a mix bowl — always tied to a stock flavor when possible. */
export type MixNote = {
  flavorId: string | null;
  name: string;
  brandName: string;
  /** Grams taken for one bowl from this position. */
  grams: number;
};

export type ShelfStockItem = {
  flavorId: string;
  brandId: string;
  brand: string;
  name: string;
  packGrams: number;
  grams: number;
};

export function parseMixNotes(raw: string): MixNote[] {
  try {
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    const out: MixNote[] = [];
    for (const item of data) {
      if (typeof item === "string" && item.trim()) {
        out.push({ flavorId: null, name: item.trim(), brandName: "", grams: 0 });
        continue;
      }
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const name = typeof row.name === "string" ? row.name.trim() : "";
      if (!name) continue;
      const flavorId =
        typeof row.flavorId === "string" && row.flavorId.trim() ? row.flavorId.trim() : null;
      const brandName = typeof row.brandName === "string" ? row.brandName.trim() : "";
      const gramsRaw = typeof row.grams === "number" ? row.grams : Number(row.grams);
      const grams =
        Number.isFinite(gramsRaw) && gramsRaw > 0 ? Math.min(500, Math.round(gramsRaw)) : 0;
      out.push({ flavorId, name, brandName, grams });
    }
    return out;
  } catch {
    return [];
  }
}

/** Display names only (legacy callers / uniqueness keys). */
export function noteNames(notes: MixNote[]): string[] {
  return notes.map((n) => n.name).filter(Boolean);
}

export function serializeMixNotes(notes: MixNote[]): string {
  return JSON.stringify(
    notes.map((n) => ({
      flavorId: n.flavorId,
      name: n.name,
      brandName: n.brandName,
      grams: n.grams,
    })),
  );
}

export function noteKey(notes: MixNote[]): string {
  return notes
    .map((n) => `${(n.flavorId || n.name).toLowerCase()}:${n.grams}`)
    .sort()
    .join("|");
}
