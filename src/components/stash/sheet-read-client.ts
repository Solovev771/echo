"use client";

import { parseSupplyText, type KnownBrand, type ParsedSheet } from "@/stash/invoice";
import { parseSheetTable } from "@/stash/sheet-table";
import { fileToJpegs, filesToJpegs } from "@/components/stash/sheet-files";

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
  const book = XLSX.read(data, { type: "array" });
  const sheetName = book.SheetNames[0];
  if (!sheetName) throw new Error("В Excel нет листов");
  const sheet = book.Sheets[sheetName];
  return XLSX.utils.sheet_to_csv(sheet, { FS: ";" });
}

async function readTableFile(file: File, brands: KnownBrand[]): Promise<ParsedSheet> {
  const name = file.name.toLowerCase();
  let text: string;
  if (name.endsWith(".xlsx") || name.endsWith(".xls") || file.type.includes("spreadsheet")) {
    text = await readXlsxAsText(file);
  } else {
    text = await file.text();
  }
  const sheet = parseSheetTable(text, brands);
  if (!sheet.rows.length) {
    throw new Error("В таблице не нашлось позиций. Нужны колонки: бренд/аромат, граммы, пачки, цена.");
  }
  return sheet;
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
    parts.push(content.items.map((item) => ("str" in item ? String(item.str) : "")).join(" "));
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
      parts.push(data.text);
    }
    return parts.join("\n");
  } finally {
    await worker.terminate();
  }
}

async function tryServerRead(images: string[]): Promise<ParsedSheet | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 18_000);
    const res = await fetch("/api/stash/supplies/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images }),
      signal: ctrl.signal,
      cache: "no-store",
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
    onStatus?.("Читаю таблицу…");
    return readTableFile(table, brands);
  }

  // Digital PDF with a text layer — no OCR needed.
  for (const file of files) {
    onStatus?.("Смотрю текст в PDF…");
    const text = await pdfTextIfAny(file);
    if (text.replace(/\s/g, "").length > 40) {
      const sheet = parseSupplyText(text, brands);
      if (sheet.rows.length) return sheet;
      const tableSheet = parseSheetTable(text, brands);
      if (tableSheet.rows.length) return tableSheet;
    }
  }

  onStatus?.("Готовлю страницы…");
  const images = await filesToJpegs(files);

  onStatus?.("Пробую быстрое чтение…");
  const fromServer = await tryServerRead(images);
  if (fromServer?.rows.length) return fromServer;

  const ocrText = await ocrImages(images, onStatus);
  const fromOcr = parseSupplyText(ocrText, brands);
  if (fromOcr.rows.length) return fromOcr;
  const fromTable = parseSheetTable(ocrText, brands);
  if (fromTable.rows.length) return fromTable;

  throw new Error(
    "Не разобрал бланк. Пришлите CSV/Excel с колонками аромат·граммы·пачки·цена, вставьте текст ниже или впишите строки вручную.",
  );
}

export async function readSupplyPaste(text: string, brands: KnownBrand[]): Promise<ParsedSheet> {
  const sheet = parseSheetTable(text, brands);
  if (!sheet.rows.length) {
    throw new Error("В тексте нет позиций с граммовкой, пачками и ценой.");
  }
  return sheet;
}

/** Expose single-file JPEG helper for tests / camera. */
export { fileToJpegs };
