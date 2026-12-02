"use client";

/** Keep payloads small for VPN → Vercel arn1 (OCR body + model vision). */
const MAX_EDGE = 1600;
const MAX_DATA = 700_000;
const MAX_IMAGES = 3;
const MAX_FILE_BYTES = 12 * 1024 * 1024;

const ALLOWED_EXT = [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"];

function assertSupportedFile(file: File) {
  const name = file.name.toLowerCase();
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".")) : "";
  if (/\.(xlsx|xls|csv|doc|docx|rtf|txt)$/i.test(name)) {
    throw new Error("Excel/Word сюда не подходит. Нужен PDF или фото таблицы (JPG, PNG, HEIC).");
  }
  const typed =
    file.type === "application/pdf" ||
    file.type.startsWith("image/") ||
    ALLOWED_EXT.includes(ext);
  if (!typed) {
    throw new Error("Этот формат не читается. Пришлите PDF или фото бланка.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("Файл больше 12 МБ. Сожмите PDF или сфотографируйте одну страницу.");
  }
}

function drawJpeg(
  source: CanvasImageSource,
  width: number,
  height: number,
  edge: number,
  quality: number,
): string {
  const scale = Math.min(1, edge / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Не удалось подготовить фото");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

function fitJpeg(source: CanvasImageSource, width: number, height: number): string {
  for (const edge of [MAX_EDGE, 1400, 1100, 900]) {
    for (const quality of [0.68, 0.55, 0.42, 0.34]) {
      const url = drawJpeg(source, width, height, edge, quality);
      if (url.length <= MAX_DATA) return url;
    }
  }
  return drawJpeg(source, width, height, 800, 0.3);
}

function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Фото не открылось. Попробуйте JPG или PDF."));
    };
    img.src = url;
  });
}

function isHeic(file: File) {
  const name = file.name.toLowerCase();
  return (
    file.type === "image/heic" ||
    file.type === "image/heif" ||
    name.endsWith(".heic") ||
    name.endsWith(".heif")
  );
}

async function heicToJpeg(file: File): Promise<Blob> {
  const { default: convert } = await import("heic2any");
  const result = await convert({ blob: file, toType: "image/jpeg", quality: 0.82 });
  const blob = Array.isArray(result) ? result[0] : result;
  if (!blob) throw new Error("Фото HEIC не открылось. Сохраните его как JPG.");
  return blob;
}

async function imageToJpeg(file: File): Promise<string> {
  const source = isHeic(file) ? await heicToJpeg(file) : file;
  try {
    const img = await blobToImage(source);
    return fitJpeg(img, img.naturalWidth, img.naturalHeight);
  } catch (err) {
    if (!isHeic(file)) {
      try {
        const blob = await heicToJpeg(file);
        const img = await blobToImage(blob);
        return fitJpeg(img, img.naturalWidth, img.naturalHeight);
      } catch {
        throw err instanceof Error ? err : new Error("Фото не открылось");
      }
    }
    throw err instanceof Error ? err : new Error("Фото не открылось");
  }
}

async function pdfToJpegs(file: File): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/stash/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages = Math.min(doc.numPages, MAX_IMAGES);
  const out: string[] = [];
  for (let number = 1; number <= pages; number += 1) {
    const page = await doc.getPage(number);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(2.4, MAX_EDGE / Math.max(base.width, base.height)),
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Не удалось открыть PDF");
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    out.push(fitJpeg(canvas, canvas.width, canvas.height));
  }
  return out;
}

export async function fileToJpegs(file: File): Promise<string[]> {
  assertSupportedFile(file);
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return pdfToJpegs(file);
  return [await imageToJpeg(file)];
}

/** Up to three pages: one PDF, or several photos of the same delivery. */
export async function filesToJpegs(files: File[]): Promise<string[]> {
  if (files.length === 0) throw new Error("Файл не выбран");
  const out: string[] = [];
  for (const file of files) {
    if (out.length >= MAX_IMAGES) break;
    try {
      const pages = await fileToJpegs(file);
      for (const page of pages) {
        out.push(page);
        if (out.length >= MAX_IMAGES) return out;
      }
    } catch (err) {
      if (files.length === 1) throw err;
      // Multi-select: skip a bad page, keep others.
      console.warn("[sheet-files]", file.name, err);
    }
  }
  if (out.length === 0) throw new Error("Файл пустой или не открылся. Нужен PDF/JPG/PNG/HEIC.");
  return out;
}
