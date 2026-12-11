import { isPackGrams, type PackGrams } from "./packs";

/** Soft cap for parsed invoice / sheet rows (upload + AI model). Prefer roomy. */
export const MAX_PARSED_SUPPLY_ROWS = 400;

export type KnownBrand = { id: string; name: string };

export type ParsedRow = {
  brandName: string;
  brandId: string | null;
  lineName: string;
  flavorName: string;
  packGrams: number;
  packs: number;
  priceKopecks: number;
};

export type ParsedSheet = {
  supplier: string;
  document: string;
  rows: ParsedRow[];
};

type BrandRule = { keys: string[]; canon: string };

/** How a printed brand name lands on a warehouse brand. Longest key wins. */
const BRAND_RULES: BrandRule[] = [
  // "Dark Side" (spaced) is how 1C/Толстой prints it; keep glued "darkside" too.
  { keys: ["dark side", "darkside", "дарксайд", "дарк сайд", "дарксаид"], canon: "Darkside" },
  { keys: ["blackburn", "блэкберн", "блекберн", "black burn", "blackbum"], canon: "BlackBurn" },
  { keys: ["сарма", "sarma"], canon: "Сарма" },
  { keys: ["sebero", "северо", "себера"], canon: "Sebero" },
  { keys: ["spectrum", "спектрум"], canon: "Spectrum" },
  { keys: ["satyr", "сатир"], canon: "Satyr" },
  { keys: ["wave", "вейв", "вэйв"], canon: "Wave" },
  { keys: ["jent", "джент", "жент"], canon: "Jent" },
  { keys: ["deus", "деус"], canon: "Deus" },
  { keys: ["kraken", "кракен"], canon: "Kraken" },
  { keys: ["musthave", "мастхэв", "маст хэв"], canon: "MustHave" },
  { keys: ["starline", "старлайн"], canon: "Starline" },
  { keys: ["bonche", "бонче"], canon: "Bonche" },
  { keys: ["element", "элемент"], canon: "Element" },
  { keys: ["dogma", "догма"], canon: "Dogma" },
  { keys: ["antagonist", "антагонист"], canon: "Antagonist" },
  { keys: ["overdose", "овердоз", "овердоус"], canon: "Overdose" },
  { keys: ["хулиган", "hooligan", "hooligun"], canon: "Хулиган" },
  { keys: ["trofimoff", "трофимофф", "трофимов"], canon: "Trofimoff's" },
  { keys: ["banger", "бангер"], canon: "Banger" },
];

const LINE_WORDS: { re: RegExp; name: string }[] = [
  { re: /(^|[^a-zа-яё0-9])360(?=$|[^a-zа-яё0-9])/i, name: "360" },
  { re: /(^|[^a-zа-яё])platinum(?=$|[^a-zа-яё])/i, name: "Platinum" },
  { re: /(^|[^a-zа-яё])(?:classic|классик)(?=$|[^a-zа-яё])/i, name: "Classic" },
  { re: /(^|[^a-zа-яё])black(?=$|[^a-zа-яё])/i, name: "Black" },
  { re: /(^|[^a-zа-яё])саботаж(?=$|[^a-zа-яё])/i, name: "Саботаж" },
  { re: /(^|[^a-zа-яё])(?:xperience|экспириенс)(?=$|[^a-zа-яё])/i, name: "Экспириенс" },
  { re: /(^|[^a-zа-яё])(?:core|кор|kop|kor)(?=$|[^a-zа-яё])/i, name: "Кор" },
  { re: /(^|[^a-zа-яё])cigar(?=$|[^a-zа-яё])/i, name: "Cigar" },
  { re: /(^|[^a-zа-яё])medium(?=$|[^a-zа-яё])/i, name: "Medium" },
  { re: /(^|[^a-zа-яё])seco(?=$|[^a-zа-яё])/i, name: "Seco" },
  { re: /(^|[^a-zа-яё])caviar(?=$|[^a-zа-яё])/i, name: "Caviar" },
  { re: /(^|[^a-zа-яё])kl(?=$|[^a-zа-яё])/i, name: "KL" },
];

const fold = (value: string) =>
  value
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[«»"'`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function tidyLine(raw: string): string {
  const folded = fold(raw);
  const known = LINE_WORDS.find((word) => fold(word.name) === folded);
  return known?.name ?? tidyName(raw);
}

function tidyName(raw: string): string {
  const clean = raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/,?\s*\d{2,3}\s*г(?:р|рамм\w*)?\.?/gi, " ")
    .replace(/\d+\s*шт(?=$|\s)/gi, " ")
    .replace(/\d+\s*%/g, " ")
    .replace(/(^|[^\p{L}])(?:крепк\p{L}*|л[её]гк\p{L}*|seco|collection|шт)(?=$|[^\p{L}])/giu, " ")
    .replace(/(^|\s)\d{1,2}(?=\s|$)/g, " ")
    .replace(/[;:]+|(?<!\d)[,.]|[,.](?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";
  const letters = clean.replace(/[^a-zа-яё]/gi, "");
  const text = letters && letters === letters.toUpperCase() ? clean.toLowerCase() : clean;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function findBrand(text: string): { canon: string; key: string } | null {
  const folded = fold(text);
  let best: { canon: string; key: string } | null = null;
  for (const rule of BRAND_RULES) {
    for (const key of rule.keys) {
      if (!folded.includes(key)) continue;
      if (!best || key.length > best.key.length) best = { canon: rule.canon, key };
    }
  }
  return best;
}

function cutBrand(title: string, key: string): string {
  const pattern = key
    .split(" ")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  const hit = new RegExp(pattern, "i").exec(title);
  if (!hit) return title;
  return title.slice(hit.index + hit[0].length);
}

function matchWarehouseBrand(canon: string, brands: KnownBrand[]): KnownBrand | null {
  const key = fold(canon);
  return brands.find((brand) => fold(brand.name) === key) ?? null;
}

/** Split a printed title into brand, line and aroma. Grams stay on the title until removed. */
export function splitTitle(title: string): { brandName: string; lineName: string; flavorName: string } {
  const brand = findBrand(title);
  const brandName = brand?.canon ?? "";
  const rest = (brand ? cutBrand(title, brand.key) : title)
    .replace(/^[\s"«»\-–—:]+/, "")
    .replace(/^s\b["'»]*\s*/i, ""); // Trofimoff"s → leftover s"

  let lineName = "";
  for (const word of LINE_WORDS) {
    const hit = word.re.exec(fold(rest));
    if (!hit) continue;
    lineName = word.name;
    break;
  }

  let nameSource = rest;
  const aroma = rest.match(/ароматом\s+(.+)$/i);
  const dash = rest.match(/[-–—]\s+(.+)$/);
  const paren = rest.match(/\(([^)]+)\)/);
  if (aroma) nameSource = aroma[1];
  else if (dash) nameSource = dash[1];
  else if (paren && /[а-яё]/i.test(paren[1])) nameSource = paren[1];
  else {
    nameSource = rest.replace(lineName, " ");
  }

  let flavorName = tidyName(nameSource).slice(0, 80);
  // "Satyr - Black" — Black is the aroma, not an empty line leftover.
  if (!flavorName && lineName) {
    flavorName = lineName;
    lineName = "";
  }
  return { brandName, lineName, flavorName };
}

type MoneyScan = { amounts: number[]; qtyHint: number | null };

function closeTo(value: number, target: number) {
  return target > 0 && Math.abs(value - target) / target < 0.03;
}

/**
 * A space in "1 206,97" is a thousands separator.
 * A space in "4 436,07" is a pack count sitting in front of 436,07,
 * which we notice because 4 × 436,07 appears later as a line sum.
 */
function scanMoney(text: string): MoneyScan {
  const raw: number[] = [];
  const re = /(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)[.,](\d{2})(?!\d)/g;
  for (const hit of text.matchAll(re)) raw.push(Number(`${hit[1].replace(/[ \u00a0]/g, "")}.${hit[2]}`));

  const amounts: number[] = [];
  let qtyHint: number | null = null;
  const re2 = /(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)[.,](\d{2})(?!\d)/g;
  for (const hit of text.matchAll(re2)) {
    const whole = hit[1];
    const fraction = Number(hit[2]) / 100;
    const grouped = whole.match(/^(\d{1,2})[ \u00a0](\d{3})$/);
    if (grouped) {
      const qty = Number(grouped[1]);
      const small = Number(grouped[2]) + fraction;
      const big = Number(`${grouped[1]}${grouped[2]}`) + fraction;
      const supported = qty >= 1 && qty <= 40 && raw.some((amount) => closeTo(amount, qty * small));
      if (supported) {
        amounts.push(small);
        qtyHint = qty;
        continue;
      }
      amounts.push(big);
      continue;
    }
    const rubles = Number(whole.replace(/[ \u00a0]/g, "")) + fraction;
    if (rubles > 0 && rubles <= 1_000_000) amounts.push(rubles);
  }
  if (amounts.length === 0) {
    for (const n of scanIntegerMoney(text)) amounts.push(n);
  }
  return { amounts, qtyHint };
}

/** Default фасовка for tobacco invoices that omit «100г» in the name. */
export const DEFAULT_PACK_GRAMS: PackGrams = 100;

export function packSize(text: string): PackGrams | 0 {
  const hits = [...text.matchAll(/(\d{2,3})\s*г(?:р|рамм\w*)?/gi)];
  for (const hit of hits) {
    const grams = Number(hit[1]);
    if (isPackGrams(grams)) return grams;
  }
  // Bare pack size before qty/price: "SEBERO Apple 100 1 1550" (TDK / 1C style).
  const bare = text.match(
    /(?:^|[\s.,;])(20|25|30|40|50|80|100|120|125|160|200|250)(?=\s+(?:\d{1,3}\s*(?:шт)?)?(?:\s+|-)?(?:\d{1,3}(?:[ \u00a0]\d{3})+|\d+)(?:[.,]\d{2})?(?:\s|$))/i,
  );
  if (bare) {
    const grams = Number(bare[1]);
    if (isPackGrams(grams)) return grams;
  }
  return 0;
}

/** Grams from the line, or 100г when the brand line has a price but no фасовка. */
export function packSizeOrDefault(text: string): PackGrams | 0 {
  return packSize(text) || (findBrand(text) && hasMoney(text) ? DEFAULT_PACK_GRAMS : 0);
}

/** Whole-ruble prices from Excel/OCR that dropped ",00". Skip grams, шт, and article codes. */
function scanIntegerMoney(text: string): number[] {
  const cleaned = text
    .replace(/\b[A-ZА-Я]{1,5}\d{2,6}\b/gi, " ") // DS757 / DT717 article codes
    .replace(/\d{2,3}\s*г(?:р|рамм\w*)?\.?/gi, " ")
    .replace(/\d{1,3}\s*шт/gi, " ")
    .replace(/(?:^|\n)\s*\d{1,3}[.)]?\s+/g, " ");
  const amounts: number[] = [];
  for (const hit of cleaned.matchAll(/(?<![.,\d])(\d{3,6})(?![.,\d])/g)) {
    const n = Number(hit[1]);
    if (n >= 150 && n <= 200_000) amounts.push(n);
  }
  return amounts;
}

function hasDecimalMoney(text: string) {
  return /(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)[.,]\d{2}(?!\d)/.test(text);
}

function hasMoney(text: string) {
  if (hasDecimalMoney(text)) return true;
  return scanIntegerMoney(text).length > 0;
}

function pieceCount(text: string, amounts: number[], qtyHint: number | null): number {
  const sht = text.match(/(\d{1,3})\s*шт/i);
  if (sht) {
    const n = Number(sht[1]);
    if (n >= 1 && n <= 500) return n;
  }
  if (qtyHint) return qtyHint;
  if (amounts.length >= 2 && amounts[0] > 0) {
    for (let i = 1; i < amounts.length; i += 1) {
      const q = Math.round(amounts[i] / amounts[0]);
      if (q >= 1 && q <= 40 && closeTo(amounts[0] * q, amounts[i])) return q;
    }
  }
  return 1;
}

/** Typical per-pack tobacco price window (rubles). Document «Итого» is far above this. */
const PACK_PRICE_MIN = 150;
const PACK_PRICE_MAX = 12_000;

function isPackPrice(rubles: number) {
  return rubles >= PACK_PRICE_MIN && rubles <= PACK_PRICE_MAX;
}

/** Price of one pack, in kopecks. 1C lines often are: цена · НДС · сумма. */
function unitKopecks(amounts: number[], packs: number, text = ""): number {
  if (amounts.length === 0) return 0;
  const packPrices = amounts.filter(isPackPrice);
  const first = amounts[0];
  const last = amounts[amounts.length - 1];
  const hasVat = /\d+\s*%|(?:^|[^а-яёa-z0-9])ндс(?=\s|$|[^а-яёa-z0-9])/i.test(text);

  // Prefer a pack-scale amount that × packs ≈ line sum (ignore document totals glued on).
  if (packs > 0 && packPrices.length) {
    for (const candidate of packPrices) {
      if (closeTo(candidate * packs, last)) return Math.round(candidate * 100);
    }
    for (const candidate of packPrices) {
      for (const other of amounts) {
        if (other > candidate && closeTo(candidate * packs, other)) {
          return Math.round(candidate * 100);
        }
      }
    }
  }

  if (packs > 0 && isPackPrice(first) && closeTo(first * packs, last)) {
    return Math.round(first * 100);
  }
  if (hasVat && amounts.length >= 2 && packs > 0) {
    // Drop VAT amount(s): keep unit price as the one that × packs ≈ line sum.
    for (const candidate of amounts.slice(0, -1)) {
      if (isPackPrice(candidate) && closeTo(candidate * packs, last)) {
        return Math.round(candidate * 100);
      }
    }
  }
  // Some PDF extracts only the line sum (5 × 1490 → 7450) without the unit price.
  // Only when qty is high — low qty with one amount is usually the unit price (2 × 4258).
  if (amounts.length === 1 && packs >= 5) {
    const unit = amounts[0] / packs;
    if (Math.abs(unit * packs - amounts[0]) < 0.02 && isPackPrice(unit)) {
      return Math.round(unit * 100);
    }
  }
  // Document total (48050) after «Итого» must not become the pack price.
  if (packPrices.length) return Math.round(packPrices[0] * 100);
  if (!isPackPrice(first) && !isPackPrice(last)) return 0;

  const paid = packs > 0 ? last / packs : last;
  const usePaid = isPackPrice(paid) && paid > first * 1.05 && paid < first * 1.4;
  const rubles = usePaid ? paid : first;
  return isPackPrice(rubles) ? Math.round(rubles * 100) : 0;
}

function stripMoneyNoise(text: string): string {
  return text
    .replace(/(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)[.,]\d{2}/g, " ")
    .replace(/\d{1,3}\s*шт/gi, " ")
    .replace(/\d{2,3}\s*г(?:р|рамм\w*)?\.?/gi, " ")
    .replace(/\b\d{1,2}\s*%/g, " ")
    .replace(/(?<![.,\d])(20|25|30|40|50|80|100|120|125|160|200|250)(?![.,\d])/g, " ")
    .replace(/(?<![.,\d])(\d{3,6})(?![.,\d])/g, (raw) => {
      const n = Number(raw);
      return n >= 150 && n <= 200_000 ? " " : raw;
    })
    .replace(/(?:^|\s)\d{1,3}(?=\s|$)/g, " ")
    .replace(/(?:^|[^а-яёa-z0-9])(?:табак|кальянн\w*|смесь)(?:\s+для\s+кальяна)?(?=\s|$|[^а-яёa-z0-9])/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseBlock(block: string, brands: KnownBrand[]): ParsedRow | null {
  const cleaned = stripInvoiceFooter(block);
  if (!cleaned || looksLikeFooter(cleaned)) return null;
  const grams = packSizeOrDefault(cleaned);
  const money = scanMoney(cleaned);
  const amounts = money.amounts;
  if (!grams || amounts.length === 0) return null;
  const packs = pieceCount(cleaned, amounts, money.qtyHint);
  const priceKopecks = unitKopecks(amounts, packs, cleaned);
  if (priceKopecks <= 0) return null;
  const split = splitTitle(stripMoneyNoise(cleaned));
  if (!split.brandName || !split.flavorName) return null;
  if (looksLikeFooter(split.flavorName)) return null;
  // Reject garbage / document-total prices (pack tobacco is well under 15k₽).
  if (priceKopecks < 50_00 || priceKopecks > PACK_PRICE_MAX * 100) return null;
  const known = matchWarehouseBrand(split.brandName, brands);
  return {
    brandName: known?.name ?? split.brandName,
    brandId: known?.id ?? null,
    lineName: split.lineName.slice(0, 40),
    flavorName: split.flavorName.slice(0, 80),
    packGrams: grams,
    packs,
    priceKopecks,
  };
}

function isTableHeader(line: string) {
  const folded = fold(line);
  return (
    (folded.includes("товар") || folded.includes("наименован") || folded.includes("номенклатур")) &&
    (folded.includes("цена") || folded.includes("кол") || folded.includes("сумма"))
  );
}

/**
 * JS `\b` is ASCII-only — it never fires after Cyrillic, so footers like
 * «Итого» / «Общий вес» were glued into the last aroma. Use a Cyrillic-safe edge.
 */
const CYR_EDGE = "(?=\\s|$|[^а-яёa-z0-9])";

/** Invoice footer / totals — not a product aroma and not a pack price. */
function looksLikeFooter(text: string) {
  return new RegExp(
    `(?:^|\\s)(?:итого(?:\\s+с\\s+ндс)?|всего\\s+наименован|всего\\s+к\\s+оплат|в\\s*т\\.?\\s*ч\\.?\\s*ндс|общий\\s+вес|руководитель|бухгалтер|менеджер|генеральн)${CYR_EDGE}`,
    "i",
  ).test(text.trim());
}

function isTableEnd(line: string) {
  return new RegExp(
    `^(итого|всего\\s+наименован|всего\\s+к\\s+оплат|в\\s*т\\.?\\s*ч\\.?\\s*ндс|общий\\s+вес|руководитель|бухгалтер|менеджер|генеральн)${CYR_EDGE}`,
    "i",
  ).test(line.trim());
}

/** Cut «Общий вес / Итого / …» that PDF normalize glued onto the last product. */
function stripInvoiceFooter(text: string): string {
  return text
    .replace(new RegExp(`\\s+общий\\s+вес${CYR_EDGE}[\\s\\S]*$`, "i"), "")
    .replace(new RegExp(`\\s+итого(?:\\s+с\\s+ндс)?${CYR_EDGE}[\\s\\S]*$`, "i"), "")
    .replace(new RegExp(`\\s+всего\\s+(?:наименован|к\\s+оплат)${CYR_EDGE}[\\s\\S]*$`, "i"), "")
    .replace(new RegExp(`\\s+в\\s*т\\.?\\s*ч\\.?\\s*ндс${CYR_EDGE}[\\s\\S]*$`, "i"), "")
    .trim();
}

function isProductStart(line: string) {
  if (isTableHeader(line) || isTableEnd(line)) return false;
  if (/^(?:табак|кальянн|смесь)(?=\s|$|[^а-яёa-z0-9])/i.test(line)) return Boolean(findBrand(line));
  if (/^\d{1,3}[.)]?\s+(?:табак|кальянн|смесь)(?=\s|$|[^а-яёa-z0-9])/i.test(line)) {
    return Boolean(findBrand(line));
  }
  if (/^\d{1,3}[.)]?\s+/.test(line) && findBrand(line) && packSize(line)) return true;
  return false;
}

function lineComplete(block: string) {
  if (!findBrand(block)) return false;
  if (!packSize(block) && !/шт/i.test(block)) return false;
  // Require шт + money so article codes (DS757) don't flush a row before цена.
  if (!/шт/i.test(block)) return false;
  return hasDecimalMoney(block) || scanIntegerMoney(block).length > 0;
}

/** Repair PDF line-breaks inside parentheses and after hyphens. */
function normalizeInvoiceText(text: string): string {
  const base = text
    .replace(/\r/g, "")
    .replace(/-\n(?=\S)/g, "")
    .replace(/\(\s*\n\s*/g, "(")
    .replace(/\n\s*\)/g, ")");
  // Join wrapped product lines, but never glue the next product or «Итого» onto aroma.
  return base.replace(/\n(?=[a-zа-яё])/gi, (match, offset, full) => {
    const nextLine = (full.slice(offset + 1).split(/\n/, 1)[0] || "").trim();
    if (isTableEnd(nextLine) || looksLikeFooter(nextLine)) return "\n";
    if (isProductStart(nextLine)) return "\n";
    if (/^(?:табак|кальянн|смесь)(?=\s|$|[^а-яёa-z0-9])/i.test(nextLine)) return "\n";
    if (findBrand(nextLine) && (packSize(nextLine) || /шт/i.test(nextLine) || hasMoney(nextLine))) {
      return "\n";
    }
    return " ";
  });
}

function blocksFromText(text: string): string[] {
  const lines = normalizeInvoiceText(text)
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const blocks: string[] = [];
  let buf = "";
  let inTable = false;

  const flush = () => {
    if (buf && lineComplete(buf)) blocks.push(buf);
    buf = "";
  };

  for (const line of lines) {
    if (isTableHeader(line)) {
      flush();
      inTable = true;
      continue;
    }
    if (isTableEnd(line)) {
      flush();
      inTable = false;
      continue;
    }

    // Single-line product already complete.
    if (lineComplete(line) && isProductStart(line)) {
      flush();
      blocks.push(line);
      continue;
    }

    if (isProductStart(line)) {
      flush();
      buf = line;
      continue;
    }

    if (!buf) {
      // Ignore bank/header crumbs until a product starts.
      if (!inTable) continue;
      if (findBrand(line)) buf = line;
      continue;
    }

    buf = `${buf} ${line}`.trim();
    if (lineComplete(buf)) {
      // Keep gluing while the next money/VAT columns may still arrive on following lines,
      // but flush when we already have шт + price + (optional) sum.
      const amounts = scanMoney(buf).amounts;
      if (/шт/i.test(buf) && amounts.length >= 1) {
        // If VAT column present, wait for a third money-like amount when `%` seen without sum yet.
        if (/\d+\s*%/.test(buf) && amounts.length < 2) continue;
        flush();
      }
    } else if (buf.length > 600) {
      buf = "";
    }
  }
  flush();
  return blocks;
}

/** Invoice № — never a bank settlement account after р/с. */
export function extractDocumentId(text: string): string {
  const labeled = text.match(
    /(?:сч[её]т\s*на\s*оплату|накладн\w*|invoice|бланк)\s*(?:№|номер|n[oо])?\s*[.:;]?\s*([A-ZА-Я0-9][A-ZА-Я0-9/-]{1,39})/i,
  );
  if (labeled?.[1] && !isBankAccountId(labeled[1]) && !/^(действителен|оплат)/i.test(labeled[1])) {
    return labeled[1];
  }

  for (const hit of text.matchAll(/(?:№|номер|n[oо])\s*[.:]?\s*([A-ZА-Я0-9][A-ZА-Я0-9/-]{2,39})/gi)) {
    const value = hit[1];
    if (isBankAccountId(value)) continue;
    if (/^(действителен|оплат)/i.test(value)) continue;
    const before = text.slice(Math.max(0, hit.index! - 24), hit.index!).toLowerCase();
    if (/р\s*\/\s*с|расч|кор\.?\s*сч|к\s*\/\s*с|лицевой|бик/.test(before)) continue;
    if (!/сч[её]т|наклад|заказ|бланк|оплат/i.test(before) && !/^[A-ZА-Я]{1,3}[-–]?\d/i.test(value)) {
      // Prefer ids like УТ-32714 / ЦБ-267 / PTDT-024251 / 09759 near invoice words.
      if (!/^\d{3,}$/.test(value)) continue;
    }
    return value;
  }
  return "";
}

function isBankAccountId(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 16 && digits.length <= 20;
}

export function parseSupplyText(text: string, brands: KnownBrand[]): ParsedSheet {
  const rows: ParsedRow[] = [];
  const seen = new Set<string>();
  for (const block of blocksFromText(text)) {
    const row = parseBlock(block, brands);
    if (!row) continue;
    const key = `${fold(row.brandName)}|${fold(row.lineName)}|${fold(row.flavorName)}|${row.packGrams}|${row.packs}|${row.priceKopecks}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  const supplierHit = text.match(/ООО\s*[«"]([^»"]{2,60})[»"]/i);
  return {
    supplier: supplierHit ? `ООО «${supplierHit[1].trim()}»` : "",
    document: extractDocumentId(text),
    rows: rows.slice(0, MAX_PARSED_SUPPLY_ROWS),
  };
}

export type ModelRow = {
  brand?: unknown;
  line?: unknown;
  name?: unknown;
  packGrams?: unknown;
  packs?: unknown;
  priceRub?: unknown;
};

export function rowsFromModel(rows: ModelRow[], brands: KnownBrand[]): ParsedRow[] {
  const out: ParsedRow[] = [];
  for (const row of rows) {
    const brandRaw = typeof row.brand === "string" ? row.brand.trim() : "";
    const lineRaw = typeof row.line === "string" ? row.line.trim() : "";
    const nameRaw = typeof row.name === "string" ? row.name.trim() : "";
    const grams = typeof row.packGrams === "number" ? row.packGrams : Number(row.packGrams);
    const packs = typeof row.packs === "number" ? row.packs : Number(row.packs);
    const priceRub = typeof row.priceRub === "number" ? row.priceRub : Number(row.priceRub);
    if (!brandRaw || !nameRaw || !isPackGrams(grams)) continue;
    if (!Number.isFinite(packs) || packs < 1 || packs > 500) continue;
    if (!Number.isFinite(priceRub) || priceRub <= 0 || priceRub > 1_000_000) continue;
    const split = splitTitle(`${brandRaw} ${lineRaw} ${nameRaw}`);
    const brandName = split.brandName || tidyName(brandRaw);
    const known = matchWarehouseBrand(brandName, brands);
    const flavorName = (split.flavorName || tidyName(nameRaw)).slice(0, 80);
    if (!flavorName) continue;
    out.push({
      brandName: known?.name ?? brandName,
      brandId: known?.id ?? null,
      lineName: (lineRaw ? tidyLine(lineRaw) : split.lineName).slice(0, 40),
      flavorName,
      packGrams: grams,
      packs: Math.round(packs),
      priceKopecks: Math.round(priceRub * 100),
    });
  }
  return out.slice(0, MAX_PARSED_SUPPLY_ROWS);
}

export function rowReady(row: ParsedRow): boolean {
  return Boolean(
    row.brandId &&
      row.flavorName.trim() &&
      isPackGrams(row.packGrams) &&
      row.packs >= 1 &&
      row.packs <= 500 &&
      row.priceKopecks > 0,
  );
}
