"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { stashJson } from "@/stash/client-fetch";
import {
  AuraDialog,
  DangerButton,
  ErrorText,
  SecondaryButton,
} from "@/components/stash/kit";

export function ShiftDeleteButton({
  venueSlug,
  reportId,
  shiftLabel,
  variant = "button",
}: {
  venueSlug: string;
  reportId: string;
  /** Human date label shown in the confirm dialog, e.g. «28 ноября». */
  shiftLabel: string;
  variant?: "button" | "icon";
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const result = await stashJson<{ ok?: boolean; error?: string }>("/api/stash/shifts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueSlug, reportId }),
      });
      if (!result.ok) {
        setError(result.error || "Не удалось удалить");
        return;
      }
      window.location.assign(`/stash/${venueSlug}/shifts`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Нет связи с сервером");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={() => {
            setError("");
            setOpen(true);
          }}
          className="stash-hit inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-400/25 bg-red-500/10 text-red-300"
          aria-label={`Удалить отчёт за ${shiftLabel}`}
        >
          <Trash2 className="size-3.5" aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setError("");
            setOpen(true);
          }}
          className="stash-hit inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-400/25 bg-red-500/10 px-3 text-sm text-red-300"
        >
          <Trash2 className="size-3.5" aria-hidden />
          Удалить
        </button>
      )}

      <AuraDialog
        open={open}
        onOpenChange={setOpen}
        title={`Удалить отчёт за ${shiftLabel}?`}
        description="Отчёт и разбор смены пропадут навсегда. Статистика пересчитается без него."
      >
        <div className="space-y-4">
          <ErrorText>{error}</ErrorText>
          <div className="grid grid-cols-2 gap-2">
            <SecondaryButton type="button" onClick={() => setOpen(false)} disabled={busy}>
              Отмена
            </SecondaryButton>
            <DangerButton type="button" onClick={confirm} disabled={busy}>
              <Trash2 className="size-4" aria-hidden />
              {busy ? "Удаляю…" : "Удалить"}
            </DangerButton>
          </div>
        </div>
      </AuraDialog>
    </>
  );
}
