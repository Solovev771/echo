"use client";

import { parseSupplyText, type KnownBrand, type ParsedSheet } from "@/stash/invoice";
import { parseSheetTable, pickRichestSheet } from "@/stash/sheet-table";
import { fileToJpegs, filesToJpegs } from "@/components/stash/sheet-files";

/** Bumped when client parse logic changes — visible in UI to confirm deploy. */
export const SUPPLY_PARSE_VERSION = "parse-v7";

function isTableFile(file: File) {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".csv") ||
    name.endsWith(".tsv") ||
    name.endsWith(".txt") ||
    name.endsWith(".xlsx") ||
    name.endsWith(".xls") ||
    file.type === "text/csv" ||
    file.type === "text/tab-separated-values" ||
    file.type === "text/plain" ||
    file.type.includes("spreadsheet") ||
    file.type === "application/vnd.ms-excel"
  );
}

async function readXlsxAsText(file: File): Promise<string> {
  const XLSX = await import("xlsx");
  const data = await file.arrayBuffer();
  const book = XLSX.read(data, { type: "array", cellDates: false, raw: false });
  if (!book.SheetNames.length) throw new Error("В Excel нет листов");
  // TDK / 1C often put the grid on sheet 2 or after a title sheet — read them all.
  const parts: string[] = [];
  for (const sheetName of book.SheetNames) {
    const sheet = book.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { FS: ";", blankrows: false });
    if (csv.replace(/[;\s]/g, "").length > 8) parts.push(csv);
  }
  if (!parts.length) throw new Error("В Excel нет заполненных листов");
  return parts.join("\n");
}

async function readTableFile(file: File, brands: KnownBrand[]): Promise<ParsedSheet> {
  const name = file.name.toLowerCase();
  let text: string;
  if (name.endsWith(".xlsx") || name.endsWith(".xls") || file.type.includes("spreadsheet")) {
    text = await readXlsxAsText(file);
  } else {
    text = await file.text();
  }
  const sheet = pickRichestSheet(parseSheetTable(text, brands), parseSupplyText(text, brands));
  if (!sheet.rows.length) {
    throw new Error("В таблице не нашлось позиций. Нужны колонки: бренд/аромат, граммы, пачки, цена.");
  }
  return sheet;
}

type PdfTextItem = {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
};

/**
 * pdf.js TextContent items are fragments. Joining with spaces alone collapses
 * every row into one line and our invoice parser returns 0 rows → OCR →
 * «Не разобрал бланк». Prefer hasEOL; fall back to Y clustering.
 */
function pdfItemsToText(items: PdfTextItem[]): string {
  const usable = items.filter((item) => typeof item.str === "string");
  if (!usable.length) return "";

  const eolCount = usable.filter((item) => item.hasEOL).length;
  if (eolCount > 0) {
    let out = "";
    for (const item of usable) {
      out += item.str ?? "";
      if (item.hasEOL) out += "\n";
    }
    return out;
  }

  const withPos = usable.filter(
    (item) => Array.isArray(item.transform) && item.transform.length >= 6,
  );
  if (withPos.length < 2) {
    return usable.map((item) => item.str ?? "").join(" ");
  }

  const sorted = [...withPos].sort((a, b) => {
    const ya = a.transform![5];
    const yb = b.transform![5];
    if (Math.abs(ya - yb) > 2.5) return yb - ya;
    return a.transform![4] - b.transform![4];
  });

  const lines: string[] = [];
  let lastY: number | null = null;
  let buf = "";
  for (const item of sorted) {
    const str = item.str ?? "";
    if (!str) continue;
    const y = item.transform![5];
    if (lastY != null && Math.abs(y - lastY) > 2.5) {
      if (buf.trim()) lines.push(buf.trim());
      buf = str;
    } else {
      if (buf && !buf.endsWith(" ") && !str.startsWith(" ")) buf += " ";
      buf += str;
    }
    lastY = y;
  }
  if (buf.trim()) lines.push(buf.trim());
  return lines.join("\n");
}

async function pdfTextIfAny(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (!(file.type === "application/pdf" || name.endsWith(".pdf"))) return "";
  const pdfjs = await import("pdfjs-dist");
  // Served from /ocr/* so a /stash auth gate never returns HTML instead of the worker.
  pdfjs.GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages = Math.min(doc.numPages, 3);
  const parts: string[] = [];
  for (let n = 1; n <= pages; n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    parts.push(pdfItemsToText(content.items as PdfTextItem[]));
  }
  return parts.join("\n");
}

async function ocrImages(images: string[], onStatus?: (msg: string) => void): Promise<string> {
  onStatus?.("Читаю фото на телефоне…");
  const { createWorker, PSM } = await import("tesseract.js");
  // Served from /ocr/* (not /stash/*) so the login proxy never swallows the assets.
  const worker = await createWorker("rus+eng", 1, {
    langPath: "/ocr/tessdata",
    gzip: true,
    workerPath: "/ocr/tesseract/worker.min.js",
    corePath: "/ocr/tesseract/tesseract-core-simd-lstm.wasm.js",
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const parts: string[] = [];
    for (let i = 0; i < images.length; i += 1) {
      onStatus?.(`Читаю страницу ${i + 1} из ${images.length}…`);
      const { data } = await worker.recognize(images[i]);
      parts.push(data.text || "");
    }
    return parts.join("\n");
  } finally {
    await worker.terminate();
  }
}

async function tryServerRead(images: string[]): Promise<ParsedSheet | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const res = await fetch("/api/stash/supplies/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images: images.slice(0, 3) }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    const data = (await res.json().catch(() => ({}))) as {
      rows?: ParsedSheet["rows"];
      supplier?: string;
      document?: string;
      error?: string;
    };
    if (res.ok && data.rows?.length) {
      return {
        supplier: data.supplier ?? "",
        document: data.document ?? "",
        rows: data.rows,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function brandHits(text: string) {
  return (
    text.match(
      /sebero|себер|blackburn|блэкберн|deus|деус|jent|джент|dark\s*side|darkside|дарк\s*сайд|дарксайд|musthave|мастхэв|spectrum|спектрум|trofimoff|трофимофф|overdose|овердоз|хулиган|hooligan|banger|бангер|satyr|сатир|sarma|сарма|kraken|кракен|wave|вейв/gi,
    ) || []
  ).length;
}

function parseFromText(text: string, brands: KnownBrand[]): ParsedSheet {
  return pickRichestSheet(parseSupplyText(text, brands), parseSheetTable(text, brands));
}

/**
 * End-to-end sheet import in the browser:
 * tables (CSV/XLSX) → PDF text → optional server AI → on-device OCR.
 */
export async function readSupplyFiles(
  files: File[],
  brands: KnownBrand[],
  onStatus?: (msg: string) => void,
): Promise<ParsedSheet> {
  if (!files.length) throw new Error("Файл не выбран");

  const table = files.find(isTableFile);
  if (table) {
    onStatus?.(`Читаю таблицу… (${SUPPLY_PARSE_VERSION})`);
    return readTableFile(table, brands);
  }

  // Digital PDF with a text layer — no OCR needed.
  let sawPdfText = false;
  for (const file of files) {
    onStatus?.(`Смотрю текст в PDF… (${SUPPLY_PARSE_VERSION})`);
    const text = await pdfTextIfAny(file);
    if (text.replace(/\s/g, "").length > 40) {
      sawPdfText = true;
      const sheet = parseFromText(text, brands);
      // Always keep any real rows. Old gate discarded 1–2 hits when brandHits>3
      // and then OCR often failed → «Не разобрал бланк».
      if (sheet.rows.length) return sheet;
      // Dense brand noise with zero rows: still try OCR, but do not pretend success.
      if (brandHits(text) === 0) {
        // Likely not an invoice text layer — fall through.
      }
    }
  }

  onStatus?.("Готовлю страницы…");
  const images = await filesToJpegs(files);

  onStatus?.("Пробую быстрое чтение…");
  const fromServer = await tryServerRead(images);

  let ocrText = "";
  let ocrError: string | null = null;
  try {
    ocrText = await ocrImages(images, onStatus);
  } catch (err) {
    ocrError = err instanceof Error ? err.message : "OCR не запустился";
  }

  const fromOcr = pickRichestSheet(
    parseSupplyText(ocrText, brands),
    parseSheetTable(ocrText, brands),
    fromServer,
  );
  if (fromOcr.rows.length) return fromOcr;

  if (ocrError) {
    throw new Error(
      `${ocrError}. ${
        sawPdfText
          ? "В PDF текст был, но позиции не собрались — вставьте строки ниже или пришлите Excel/CSV."
          : "Пришлите CSV/Excel, вставьте текст ниже или впишите строки вручную."
      }`,
    );
  }

  throw new Error(
    sawPdfText
      ? "В PDF нашёл текст, но не собрал позиции. Вставьте строки бланка ниже или пришлите CSV/Excel."
      : "Не разобрал бланк. Пришлите CSV/Excel с колонками аромат·граммы·пачки·цена, вставьте текст ниже или впишите строки вручную.",
  );
}

export async function readSupplyPaste(text: string, brands: KnownBrand[]): Promise<ParsedSheet> {
  const sheet = pickRichestSheet(parseSheetTable(text, brands), parseSupplyText(text, brands));
  if (!sheet.rows.length) {
    throw new Error("В тексте нет позиций с граммовкой, пачками и ценой.");
  }
  return sheet;
}

/** Expose single-file JPEG helper for tests / camera. */
export { fileToJpegs };

/** Test hook: rebuild PDF text the same way the browser import does. */
export { pdfItemsToText };
