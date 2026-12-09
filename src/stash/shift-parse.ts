/** Parse a pasted «закрытие смены» note into structured fields. */

export type ParsedShiftStaff = {
  role: "admin" | "km";
  name: string;
  /** Salary in whole rubles; admins have 0 unless we add rules later. */
  salaryRub: number;
};

export type ParsedShiftItem = {
  name: string;
  qty: number;
};

export type ParsedShift = {
  shiftDate: string; // YYYY-MM-DD
  totalCashRub: number;
  points: number;
  adminName: string;
  staff: ParsedShiftStaff[];
  hookahCount: number;
  hookahCashRub: number; // rubles with kopecks as fraction stored ×100 → we keep float*100 as int kopecks
  hookahCashKopecks: number;
  items: ParsedShiftItem[];
};

const FIXED_KM_SALARY = 5500;
const KM_PERCENT = 0.13;

/** Diminutives / spelling variants → one display name for the same master. */
const KM_NAME_ALIASES: Record<string, string> = {
  даня: "Даниил",
  даниил: "Даниил",
  данил: "Даниил",
  миша: "Михаил",
  михаил: "Михаил",
  михаила: "Михаил",
};

/** Collapse «Даня»/«Даниил», «Миша»/«Михаил», etc. */
export function normalizeKmName(raw: string): string {
  const trimmed = raw.replace(/[✔️✅]/g, "").trim().replace(/\s+/g, " ");
  if (!trimmed) return trimmed;
  const key = trimmed.toLowerCase();
  return KM_NAME_ALIASES[key] ?? trimmed;
}

/** Stable URL segment for admin KM report pages (latin for known masters). */
const KM_STAFF_SLUGS: Record<string, string> = {
  даниил: "daniil",
  михаил: "mihail",
  егор: "egor",
  александр: "aleksandr",
  саша: "aleksandr",
};

const KM_STAFF_SLUG_NAMES: Record<string, string> = {
  daniil: "Даниил",
  mihail: "Михаил",
  egor: "Егор",
  aleksandr: "Александр",
};

/** Path segment for `/stash/{venue}/shifts/staff/{slug}`. */
export function kmStaffSlug(name: string): string {
  const normalized = normalizeKmName(name);
  const key = normalized.toLowerCase();
  if (KM_STAFF_SLUGS[key]) return KM_STAFF_SLUGS[key];
  return encodeURIComponent(normalized);
}

/** Resolve staff route param back to a display/canonical KM name. */
export function kmNameFromStaffSlug(slugRaw: string): string {
  const slug = decodeURIComponent(slugRaw || "").trim();
  if (!slug) return "";
  const fromLatin = KM_STAFF_SLUG_NAMES[slug.toLowerCase()];
  if (fromLatin) return fromLatin;
  return normalizeKmName(slug);
}

/** «210520» or «97 323,09» → number */
export function parseRuNumber(raw: string): number {
  const cleaned = raw
    .replace(/\s/g, "")
    .replace(/\u00a0/g, "")
    .replace(",", ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function parseDateRu(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * KM pay: one master → 13% of hookah cash («Итого кальяны»), floor 5500;
 * two or more → fixed 5500 each.
 */
export function kmSalaryRub(hookahCashRub: number, kmCount: number): number {
  if (kmCount <= 0) return 0;
  if (kmCount === 1) {
    const pct = Math.round(hookahCashRub * KM_PERCENT);
    return Math.max(FIXED_KM_SALARY, pct);
  }
  return FIXED_KM_SALARY;
}

export function parseShiftText(text: string): { ok: true; data: ParsedShift } | { ok: false; error: string } {
  const raw = text.replace(/\r\n/g, "\n").trim();
  if (!raw) return { ok: false, error: "Вставьте текст закрытия смены" };

  const dateMatch =
    raw.match(/Закрытие\s+смены\s*[:：]?\s*(\d{1,2}[./]\d{1,2}[./]\d{4})/i) ||
    raw.match(/смен[аы]?\s*[:：]?\s*(\d{1,2}[./]\d{1,2}[./]\d{4})/i);
  if (!dateMatch) return { ok: false, error: "Не нашёл дату смены (ожидаю «Закрытие смены : ДД.ММ.ГГГГ»)" };
  const shiftDate = parseDateRu(dateMatch[1]);
  if (!shiftDate) return { ok: false, error: "Дата смены выглядит странно" };

  const totalMatch = raw.match(/Итого\s*[:：]\s*([\d\s\u00a0]+)/i);
  if (!totalMatch) return { ok: false, error: "Не нашёл «Итого: …» (общая касса)" };
  const totalCashRub = Math.round(parseRuNumber(totalMatch[1]));
  if (!Number.isFinite(totalCashRub) || totalCashRub < 0) {
    return { ok: false, error: "Общая касса не разобралась" };
  }

  const pointsMatch = raw.match(/Баллы\s*[:：]?\s*([\d\s\u00a0]+)/i);
  const points = pointsMatch ? Math.round(parseRuNumber(pointsMatch[1])) : 0;
  if (!Number.isFinite(points) || points < 0) return { ok: false, error: "Баллы не разобрались" };

  const adminMatch = raw.match(/Админ\s*[-–—:：]\s*(.+)/i);
  const adminName = adminMatch ? adminMatch[1].replace(/[✔️✅]/g, "").trim() : "";
  if (!adminName) return { ok: false, error: "Не нашёл администратора («Админ - …»)" };

  const kmNames: string[] = [];
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*Км\s*[-–—:：]\s*(.+?)\s*$/i);
    if (m) {
      const name = normalizeKmName(m[1]);
      if (name) kmNames.push(name);
    }
  }
  if (kmNames.length === 0) return { ok: false, error: "Не нашёл кальянных мастеров («Км - …»)" };

  // Cash right after count: «41 шт (97323,09)» / «22шт - 52460,48» / «15шт 33840».
  const hookahMatch = raw.match(
    /Итого\s+кальяны?\s*[:：]?\s*(\d+)\s*шт\.?[ \t]*(?:\(([^)]+)\)|[-–—:：][ \t]*([\d\s\u00a0]+(?:[.,]\d+)?)|([\d\s\u00a0]*\d+(?:[.,]\d+)?))/i,
  );
  if (!hookahMatch) {
    return {
      ok: false,
      error:
        "Не нашёл «Итого кальяны: N шт …» — сумма сразу после шт, в скобках или через тире",
    };
  }
  const hookahCount = Number(hookahMatch[1]);
  const cashRaw = (hookahMatch[2] || hookahMatch[3] || hookahMatch[4] || "").trim();
  const hookahCash = parseRuNumber(cashRaw);
  if (!Number.isFinite(hookahCount) || hookahCount < 0) {
    return { ok: false, error: "Количество кальянов не разобралось" };
  }
  if (!cashRaw || !Number.isFinite(hookahCash) || hookahCash < 0) {
    return {
      ok: false,
      error: "Кальянная касса не разобралась — пример: «22 шт (52460)» или «22шт - 52460»",
    };
  }
  const hookahCashKopecks = Math.round(hookahCash * 100);

  // One KM: % of hookah cash (not the full register). Two+: fixed 5500 each.
  const salary = kmSalaryRub(hookahCash, kmNames.length);
  const staff: ParsedShiftStaff[] = [
    { role: "admin", name: adminName, salaryRub: 0 },
    ...kmNames.map((name) => ({ role: "km" as const, name, salaryRub: salary })),
  ];

  const items: ParsedShiftItem[] = [];
  const afterHookah = raw.slice(hookahMatch.index! + hookahMatch[0].length);
  for (const line of afterHookah.split("\n")) {
    const m = line.match(/^\s*(.+?)\s*[-–—]\s*(\d+)\s*шт\.?\s*$/i);
    if (!m) continue;
    const name = m[1].trim();
    const qty = Number(m[2]);
    if (!name || !Number.isFinite(qty) || qty < 0) continue;
    items.push({ name, qty });
  }

  return {
    ok: true,
    data: {
      shiftDate,
      totalCashRub,
      points,
      adminName,
      staff,
      hookahCount,
      hookahCashRub: hookahCash,
      hookahCashKopecks,
      items,
    },
  };
}

export function formatRub(n: number) {
  return `${Math.round(n).toLocaleString("ru-RU")} ₽`;
}

export function formatKopecksAsRub(kopecks: number) {
  const rub = kopecks / 100;
  return `${rub.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽`;
}

export function formatShiftDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Moscow",
  });
}
