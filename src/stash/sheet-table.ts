import {
  parseSupplyText,
  packSize,
  splitTitle,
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
  { col: "name", keys: ["name", "flavor", "аромат", "вкус", "товар", "наименование", "номенклатура"] },
  { col: "grams", keys: ["grams", "gram", "вес", "грамм", "фасовка", "packgrams"] },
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

/**
 * Parse CSV/TSV/semicolon tables, or fall back to free-text invoice parsing.
 */
export function parseSheetTable(text: string, brands: KnownBrand[]): ParsedSheet {
  const raw = text.replace(/^\uFEFF/, "").trim();
  if (!raw) return { supplier: "", document: "", rows: [] };

  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2) {
    const delim = detectDelim(lines[0]);
    const headerCells = splitDelimitedLine(lines[0], delim);
    const cols = mapHeaders(headerCells);
    const hasName = cols.name != null || cols.brand != null;
    const hasQty = cols.packs != null || cols.grams != null || cols.price != null;
    if (hasName && hasQty && headerCells.length >= 2) {
      const rows: ParsedRow[] = [];
      let supplier = "";
      let document = "";
      for (const line of lines.slice(1)) {
        const cells = splitDelimitedLine(line, delim);
        const brandRaw = cols.brand != null ? cells[cols.brand] || "" : "";
        const lineRaw = cols.line != null ? cells[cols.line] || "" : "";
        const nameRaw =
          cols.name != null ? cells[cols.name] || "" : brandRaw ? "" : cells[0] || "";
        const title = [brandRaw, lineRaw, nameRaw].filter(Boolean).join(" ");
        const gramsCol =
          cols.grams != null ? parseIntSafe(cells[cols.grams] || "") : null;
        const packsCol =
          cols.packs != null ? parseIntSafe(cells[cols.packs] || "") : null;
        const priceCol =
          cols.price != null ? parseRub(cells[cols.price] || "") : null;
        const sumCol = cols.sum != null ? parseRub(cells[cols.sum] || "") : null;
        if (cols.supplier != null && !supplier) supplier = (cells[cols.supplier] || "").slice(0, 80);
        if (cols.document != null && !document) {
          const doc = (cells[cols.document] || "").trim();
          // Never take a bank account as the blank number.
          if (doc && !/^\d{16,20}$/.test(doc.replace(/\D/g, ""))) document = doc.slice(0, 40);
        }

        const packGrams =
          (gramsCol && isPackGrams(gramsCol) ? gramsCol : 0) ||
          packSize(title) ||
          packSize(cells.join(" "));
        let packs = packsCol && packsCol >= 1 && packsCol <= 500 ? packsCol : 0;
        let priceRub = priceCol;
        if ((!priceRub || priceRub <= 0) && sumCol && packs > 0) priceRub = sumCol / packs;
        if ((!packs || packs < 1) && priceRub && sumCol && sumCol >= priceRub) {
          const guessed = Math.round(sumCol / priceRub);
          if (guessed >= 1 && guessed <= 500) packs = guessed;
        }
        if (!packs) packs = 1;

        if (!title || !packGrams || !priceRub || priceRub <= 0) {
          const fallback = parseSupplyText(line.replaceAll(delim, " "), brands);
          for (const row of fallback.rows) rows.push(row);
          continue;
        }

        const split = splitTitle(title);
        const known =
          matchBrand(brandRaw, brands) ||
          matchBrand(split.brandName, brands) ||
          null;
        const brandName = known?.name || split.brandName || brandRaw.trim();
        const flavorName = (split.flavorName || nameRaw || title).trim().slice(0, 80);
        if (!brandName || !flavorName) {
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
        return { supplier, document, rows: rows.slice(0, 120) };
      }
    }
  }

  return parseSupplyText(raw, brands);
}
