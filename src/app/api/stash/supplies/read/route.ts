import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, jsonError, readBody } from "@/stash/api";
import { db } from "@/stash/db";
import { readSupplyImages } from "@/stash/invoice-ocr";

export const maxDuration = 60;

const schema = z.object({
  images: z.array(z.string().min(32).max(1_200_000)).min(1).max(3),
});

export async function POST(request: Request) {
  const auth = await apiUser();
  if (!auth.ok) return auth.response;

  let body: Awaited<ReturnType<typeof readBody<typeof schema>>>;
  try {
    body = await readBody(
      request,
      schema,
      "Не получилось прочитать файл. Пришлите JPG, PNG, HEIC или PDF до трёх страниц.",
    );
  } catch {
    return jsonError(
      "Файл слишком тяжёлый для сети. Сожмите PDF или пришлите 1–2 фото таблицы.",
      413,
    );
  }
  if (!body.ok) return body.response;

  try {
    const brands = await db().query.brands.findMany();
    const known = brands.map((brand) => ({ id: brand.id, name: brand.name }));
    const sheet = await readSupplyImages(body.data.images, known);
    if (sheet.rows.length === 0) {
      return jsonError(
        sheet.hint ||
          "На бланке не нашлось позиций. Снимите таблицу ближе или впишите строки вручную.",
        422,
      );
    }
    return NextResponse.json({
      ok: true,
      supplier: sheet.supplier,
      document: sheet.document,
      rows: sheet.rows,
      reader: sheet.reader,
    });
  } catch (err) {
    console.error("[stash/supplies/read]", err instanceof Error ? err.message : err);
    return jsonError(
      "Сервер не успел прочитать бланк. Попробуйте ещё раз или впишите строки вручную.",
      503,
    );
  }
}
