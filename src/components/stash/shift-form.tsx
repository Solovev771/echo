"use client";

import { useMemo, useState } from "react";
import { stashJson } from "@/stash/client-fetch";
import {
  formatKopecksAsRub,
  formatRub,
  formatShiftDate,
  kmSalaryRub,
  parseShiftText,
} from "@/stash/shift-parse";
import { attributeShiftItemsToPerson } from "@/stash/shift-attribution";
import { KmStaffReportButton } from "@/components/stash/km-staff-report-button";
import { ErrorText, Field, PrimaryButton, SecondaryButton, inputClass } from "@/components/stash/kit";

const PLACEHOLDER = `Закрытие смены : 28.11.2026
Итого: 210520
Баллы: 6536
Админ - Саша
Км- Даниил
Км- Михаил
Итого кальяны: 41 шт (97323)
Классика- 38 шт`;

export function ShiftForm({
  venueSlug,
  reportId,
  initialText = "",
}: {
  venueSlug: string;
  reportId?: string;
  initialText?: string;
}) {
  const editing = Boolean(reportId);
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const preview = useMemo(() => {
    if (text.trim().length < 10) return null;
    return parseShiftText(text);
  }, [text]);

  async function save() {
    setBusy(true);
    setError("");
    try {
      const result = await stashJson<{ id?: string; error?: string }>("/api/stash/shifts", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editing ? { venueSlug, reportId, text } : { venueSlug, text },
        ),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const id = result.data.id || reportId;
      window.location.assign(`/stash/${venueSlug}/shifts/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Нет связи с сервером");
    } finally {
      setBusy(false);
    }
  }

  const parsed = preview?.ok ? preview.data : null;
  const parseError = preview && !preview.ok ? preview.error : "";

  return (
    <div className="space-y-4">
      <Field
        label={editing ? "Текст отчёта (можно поправить и пересохранить)" : "Текст закрытия смены"}
        hint="Кальянная касса сразу после «N шт» — в скобках или через тире: «22 шт (52460)» / «22шт - 52460»"
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={14}
          placeholder={PLACEHOLDER}
          className={`${inputClass} h-auto min-h-[16rem] resize-y py-3 font-mono text-[13px] leading-relaxed`}
        />
      </Field>

      {parseError ? <ErrorText>{parseError}</ErrorText> : null}

      {parsed ? (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm">
          <p className="font-semibold">{formatShiftDate(parsed.shiftDate)}</p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
            <dt className="text-[var(--aura-muted)]">Касса</dt>
            <dd className="text-right tabular-nums font-medium">{formatRub(parsed.totalCashRub)}</dd>
            <dt className="text-[var(--aura-muted)]">Баллы</dt>
            <dd className="text-right tabular-nums">{parsed.points.toLocaleString("ru-RU")}</dd>
            <dt className="text-[var(--aura-muted)]">Админ</dt>
            <dd className="text-right">{parsed.adminName}</dd>
            <dt className="text-[var(--aura-muted)]">Кальяны</dt>
            <dd className="text-right tabular-nums">
              {parsed.hookahCount} шт · {formatKopecksAsRub(parsed.hookahCashKopecks)}
            </dd>
          </dl>
          <div className="border-t border-white/8 pt-2">
            <p className="mb-1 text-xs text-[var(--aura-muted)]">Смена · ЗП Км</p>
            {(() => {
              const kmStaff = parsed.staff.filter((s) => s.role === "km");
              const sold = attributeShiftItemsToPerson(parsed.items, kmStaff.length);
              return (
                <>
                  <ul className="space-y-2">
                    {kmStaff.map((s) => (
                      <li key={s.name}>
                        <KmStaffReportButton
                          venueSlug={venueSlug}
                          name={s.name}
                          salaryLabel={formatRub(s.salaryRub)}
                          month={parsed.shiftDate.slice(0, 7)}
                        />
                        {sold.length > 0 ? (
                          <p className="mt-1 text-[11px] leading-snug text-[var(--aura-muted)]">
                            На смене:{" "}
                            {sold
                              .map((item) => `${item.label} ${item.qty}`)
                              .join(" · ")}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] leading-snug text-[var(--aura-muted)]">
                    {kmStaff.length === 1
                      ? `Один Км: 13% от кальянной кассы (${formatKopecksAsRub(parsed.hookahCashKopecks)}), но не меньше ${formatRub(5500)} → ${formatRub(kmSalaryRub(parsed.hookahCashRub, 1))}. Кнопка ведёт в отчёт Км.`
                      : `Двое и больше Км: фиксировано ${formatRub(5500)} каждому. Продажи в отчёте — полные позиции смены каждому. Кнопка ведёт в отчёт Км.`}
                  </p>
                </>
              );
            })()}
          </div>
          {parsed.items.length > 0 ? (
            <div className="border-t border-white/8 pt-2">
              <p className="mb-1 text-xs text-[var(--aura-muted)]">Позиции</p>
              <ul className="space-y-1">
                {parsed.items.map((item) => (
                  <li key={item.name} className="flex justify-between gap-2">
                    <span>{item.name}</span>
                    <span className="tabular-nums">{item.qty} шт</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <ErrorText>{error}</ErrorText> : null}

      <div className="flex flex-wrap gap-2">
        <PrimaryButton type="button" disabled={busy || !parsed} onClick={save}>
          {busy ? "Сохраняю…" : editing ? "Сохранить изменения" : "Сохранить смену"}
        </PrimaryButton>
        {editing ? (
          <SecondaryButton
            type="button"
            disabled={busy}
            onClick={() => window.location.assign(`/stash/${venueSlug}/shifts/${reportId}`)}
          >
            Отмена
          </SecondaryButton>
        ) : text ? (
          <SecondaryButton type="button" disabled={busy} onClick={() => setText("")}>
            Очистить
          </SecondaryButton>
        ) : null}
      </div>
    </div>
  );
}
