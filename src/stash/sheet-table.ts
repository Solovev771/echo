import { parseSupplyText, type KnownBrand, type ParsedRow, type ParsedSheet } from "./invoice";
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
  | "supplier"
  | "document";

const HEADER_MAP: Array<{ col: Col; keys: string[] }> = [
  { col: "brand", keys: ["brand", "бренд", "производитель", "марка"] },
  { col: "line", keys: ["line", "линейка", "линия", "серия"] },
  { col: "name", keys: ["name", "flavor", "аромат", "вкус", "товар", "наименование", "номенклатура"] },
  { col: "grams", keys: ["grams", "gram", "вес", "грамм", "фасовка", "packgrams"] },
  { col: "packs", keys: ["packs", "qty", "количество", "колво", "пачек", "пачки", "pack", "шт"] },
  { col: "price", keys: ["price", "цена", "стоимость", "ценапачки"] },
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
    const hasQty = cols.packs != null || cols.grams != null;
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
        const grams =
          cols.grams != null ? parseIntSafe(cells[cols.grams] || "") : null;
        const packs =
          cols.packs != null ? parseIntSafe(cells[cols.packs] || "") : 1;
        const priceRub =
          cols.price != null ? parseRub(cells[cols.price] || "") : null;
        if (cols.supplier != null && !supplier) supplier = (cells[cols.supplier] || "").slice(0, 80);
        if (cols.document != null && !document) document = (cells[cols.document] || "").slice(0, 40);

        const packGrams = grams && isPackGrams(grams) ? grams : null;
        if (!title || !packGrams || !packs || packs < 1 || packs > 500 || !priceRub) {
          // Try free-text parse of the row if columns are messy.
          const fallback = parseSupplyText(line, brands);
          for (const row of fallback.rows) rows.push(row);
          continue;
        }
        const known = matchBrand(brandRaw, brands);
        const flavorName = (nameRaw || title).trim().slice(0, 80);
        if (!flavorName) continue;
        rows.push({
          brandName: known?.name ?? brandRaw.trim() ?? flavorName,
          brandId: known?.id ?? null,
          lineName: lineRaw.trim().slice(0, 40),
          flavorName,
          packGrams,
          packs,
          priceKopecks: Math.round(priceRub * 100),
        });
      }
      if (rows.length) {
        return { supplier, document, rows: rows.slice(0, 80) };
      }
    }
  }

  return parseSupplyText(raw, brands);
}
