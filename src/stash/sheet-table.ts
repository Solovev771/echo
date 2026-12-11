import {
  parseSupplyText,
  packSize,
  splitTitle,
  extractDocumentId,
  DEFAULT_PACK_GRAMS,
  MAX_PARSED_SUPPLY_ROWS,
  type KnownBrand,
  type ParsedRow,
  type ParsedSheet,
} from "./invoice";
import { isPackGrams } from "./packs";

/** Split a CSV/TSV line with quotes. */
export function splitDelimitedLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delim && !inQuotes) {
      out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function detectDelim(header: string): "," | ";" | "\t" {
  const commas = (header.match(/,/g) || []).length;
  const semis = (header.match(/;/g) || []).length;
  const tabs = (header.match(/\t/g) || []).length;
  if (tabs >= commas && tabs >= semis && tabs > 0) return "\t";
  if (semis >= commas) return ";";
  return ",";
}

function foldHeader(value: string) {
  return value
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[^a-zа-я0-9]+/gi, "");
}

type Col =
  | "brand"
  | "line"
  | "name"
  | "grams"
  | "packs"
  | "price"
  | "sum"
  | "supplier"
  | "document";

const HEADER_MAP: Array<{ col: Col; keys: string[] }> = [
  { col: "brand", keys: ["brand", "бренд", "производитель", "марка"] },
  { col: "line", keys: ["line", "линейка", "линия", "серия"] },
  {
    col: "name",
    keys: ["name", "flavor", "аромат", "вкус", "товар", "наименование", "номенклатура", "название"],
  },
  { col: "grams", keys: ["grams", "gram", "вес", "грамм", "фасовка", "packgrams", "упаковка"] },
  { col: "packs", keys: ["packs", "qty", "количество", "колво", "пачек", "пачки", "pack", "шт"] },
  { col: "price", keys: ["price", "цена", "ценапачки", "ценаед"] },
  { col: "sum", keys: ["sum", "сумма", "стоимость", "итог"] },
  { col: "supplier", keys: ["supplier", "поставщик", "продавец"] },
  { col: "document", keys: ["document", "doc", "номердокумента", "счетфактура", "счётфактура", "invoice"] },
];

function mapHeaders(cells: string[]): Partial<Record<Col, number>> {
  const map: Partial<Record<Col, number>> = {};
  cells.forEach((cell, index) => {
    const key = foldHeader(cell);
    for (const rule of HEADER_MAP) {
      if (map[rule.col] != null) continue;
      if (rule.keys.some((k) => key === k || key.includes(k))) map[rule.col] = index;
    }
  });
  return map;
}

function parseRub(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, "").replace(",", ".").replace(/[^\d.]/g, "");
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) return null;
  return n;
}

function parseIntSafe(raw: string): number | null {
  const n = Number(String(raw).replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return Math.round(n);
}

function matchBrand(name: string, brands: KnownBrand[]): KnownBrand | null {
  const key = name.trim().toLowerCase().replaceAll("ё", "е");
  if (!key) return null;
  return brands.find((b) => b.name.toLowerCase().replaceAll("ё", "е") === key) ?? null;
}

function headerScore(cells: string[]): number {
  const cols = mapHeaders(cells);
  let score = 0;
  if (cols.name != null || cols.brand != null) score += 2;
  if (cols.packs != null || cols.grams != null) score += 2;
  if (cols.price != null || cols.sum != null) score += 2;
  if (cells.length >= 3) score += 1;
  return score;
}

/** 1C / TDK sheets often put ООО + р/с above the real header row. */
function findHeaderIndex(lines: string[]): { index: number; delim: "," | ";" | "\t" } | null {
  let best: { index: number; delim: "," | ";" | "\t"; score: number } | null = null;
  for (let i = 0; i < Math.min(lines.length, 30); i += 1) {
    const delim = detectDelim(lines[i]);
    const cells = splitDelimitedLine(lines[i], delim);
    const score = headerScore(cells);
    if (score < 4) continue;
    if (!best || score > best.score) best = { index: i, delim, score };
  }
  return best ? { index: best.index, delim: best.delim } : null;
}

/**
 * Parse CSV/TSV/semicolon tables, or fall back to free-text invoice parsing.
 */
export function parseSheetTable(text: string, brands: KnownBrand[]): ParsedSheet {
  const raw = text.replace(/^\uFEFF/, "").trim();
  if (!raw) return { supplier: "", document: "", rows: [] };

  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const header = lines.length >= 2 ? findHeaderIndex(lines) : null;
  if (header) {
    const { index, delim } = header;
    const headerCells = splitDelimitedLine(lines[index], delim);
    const cols = mapHeaders(headerCells);
    const rows: ParsedRow[] = [];
    let supplier = "";
    let document = "";
    for (const line of lines.slice(index + 1)) {
      const cells = splitDelimitedLine(line, delim);
      if (cells.every((c) => !c)) continue;
      const brandRaw = cols.brand != null ? cells[cols.brand] || "" : "";
      const lineRaw = cols.line != null ? cells[cols.line] || "" : "";
      const nameRaw =
        cols.name != null ? cells[cols.name] || "" : brandRaw ? "" : cells[0] || "";
      const title = [brandRaw, lineRaw, nameRaw].filter(Boolean).join(" ");
      // Skip footer / totals rows (and names that already absorbed «Общий вес · Итого»).
      // Avoid JS `\b` — it does not work after Cyrillic letters.
      if (
        !title ||
        /^(итого|всего|сумма|ндс)(?=\s|$|[^а-яёa-z0-9])/i.test(title.trim()) ||
        /(?:^|\s)(?:итого(?:\s+с\s+ндс)?|общий\s+вес|всего\s+наименован|в\s*т\.?\s*ч\.?\s*ндс)(?=\s|$|[^а-яёa-z0-9])/i.test(
          title,
        )
      ) {
        continue;
      }

      const gramsCol = cols.grams != null ? parseIntSafe(cells[cols.grams] || "") : null;
      const packsCol = cols.packs != null ? parseIntSafe(cells[cols.packs] || "") : null;
      let priceCol = cols.price != null ? parseRub(cells[cols.price] || "") : null;
      const sumCol = cols.sum != null ? parseRub(cells[cols.sum] || "") : null;
      // Document «Итого» in the price column is not a pack price.
      if (priceCol != null && priceCol > 12_000) priceCol = null;
      if (sumCol != null && packsCol && packsCol >= 1 && sumCol / packsCol > 12_000) {
        // Line total also looks like a document total — drop the row.
        continue;
      }
      if (cols.supplier != null && !supplier) supplier = (cells[cols.supplier] || "").slice(0, 80);
      if (cols.document != null && !document) {
        const doc = (cells[cols.document] || "").trim();
        if (doc && !/^\d{16,20}$/.test(doc.replace(/\D/g, ""))) document = doc.slice(0, 40);
      }

      const packGrams =
        (gramsCol && isPackGrams(gramsCol) ? gramsCol : 0) ||
        packSize(title) ||
        packSize(cells.join(" ")) ||
        (priceCol || sumCol ? DEFAULT_PACK_GRAMS : 0);
      let packs = packsCol && packsCol >= 1 && packsCol <= 500 ? packsCol : 0;
      let priceRub = priceCol;
      if ((!priceRub || priceRub <= 0) && sumCol && packs > 0) priceRub = sumCol / packs;
      if ((!packs || packs < 1) && priceRub && sumCol && sumCol >= priceRub) {
        const guessed = Math.round(sumCol / priceRub);
        if (guessed >= 1 && guessed <= 500) packs = guessed;
      }
      if (!packs) packs = 1;

      if (!packGrams || !priceRub || priceRub <= 0 || priceRub > 12_000) {
        const fallback = parseSupplyText(line.replaceAll(delim, " "), brands);
        for (const row of fallback.rows) rows.push(row);
        continue;
      }

      const split = splitTitle(title);
      const known =
        matchBrand(brandRaw, brands) || matchBrand(split.brandName, brands) || null;
      const brandName = known?.name || split.brandName || brandRaw.trim();
      let flavorName = (split.flavorName || nameRaw || title).trim().slice(0, 80);
      flavorName = flavorName
        .replace(/\s+общий\s+вес(?=\s|$|[^а-яёa-z0-9])[\s\S]*$/i, "")
        .replace(/\s+итого(?=\s|$|[^а-яёa-z0-9])[\s\S]*$/i, "")
        .trim()
        .slice(0, 80);
      if (
        !brandName ||
        !flavorName ||
        /(?:итого|общий\s+вес|всего\s+наименован)(?=\s|$|[^а-яёa-z0-9])/i.test(flavorName)
      ) {
        const fallback = parseSupplyText(line.replaceAll(delim, " "), brands);
        for (const row of fallback.rows) rows.push(row);
        continue;
      }
      rows.push({
        brandName,
        brandId: known?.id ?? null,
        lineName: (lineRaw.trim() || split.lineName).slice(0, 40),
        flavorName,
        packGrams,
        packs,
        priceKopecks: Math.round(priceRub * 100),
      });
    }
    if (rows.length) {
      return {
        supplier,
        document: document || extractDocumentId(raw),
        rows: rows.slice(0, MAX_PARSED_SUPPLY_ROWS),
      };
    }
  }

  return parseSupplyText(raw, brands);
}

/** Prefer the parse that recovered the most product rows. */
export function pickRichestSheet(...sheets: Array<ParsedSheet | null | undefined>): ParsedSheet {
  const empty: ParsedSheet = { supplier: "", document: "", rows: [] };
  let best = empty;
  for (const sheet of sheets) {
    if (!sheet) continue;
    if (sheet.rows.length > best.rows.length) best = sheet;
  }
  return best;
}
