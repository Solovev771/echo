"use client";

import { CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuraDialog, ErrorText, PrimaryButton, SecondaryButton } from "@/components/stash/kit";
import { formatGrams } from "@/stash/stock-level";

export function SupplyApprove({
  venueSlug,
  supplyId,
  totalGrams,
  lineCount,
  submittedBy,
}: {
  venueSlug: string;
  supplyId: string;
  totalGrams: number;
  lineCount: number;
  submittedBy: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function approve() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/stash/supplies/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueSlug, supplyId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Не удалось одобрить");
        return;
      }
      setOpen(false);
      router.replace(`/stash/${venueSlug}/supplies/${supplyId}?done=1`);
      router.refresh();
    } catch {
      setError("Нет связи с сервером");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="rounded-2xl border border-[var(--aura-amber)]/35 bg-[var(--aura-amber)]/10 p-4">
        <p className="text-sm font-medium text-[#f0a65a]">Ждёт вашего одобрения</p>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Внёс {submittedBy}. На склад позиции попадут только после вашей кнопки.
        </p>
        <PrimaryButton type="button" className="mt-3 h-11 w-full" onClick={() => setOpen(true)}>
          <CheckCircle2 className="size-4" aria-hidden />
          Одобрить и провести на склад
        </PrimaryButton>
      </div>

      {open ? (
        <AuraDialog
          open
          onOpenChange={(next) => !busy && setOpen(next)}
          title="Одобрить поставку?"
          description={`Остатки увеличатся на ${formatGrams(totalGrams)} · ${lineCount} поз. Отменить потом можно только расходом.`}
        >
          <div className="space-y-4">
            <ErrorText>{error}</ErrorText>
            <div className="grid grid-cols-2 gap-2">
              <SecondaryButton type="button" disabled={busy} onClick={() => setOpen(false)}>
                Назад
              </SecondaryButton>
              <PrimaryButton type="button" disabled={busy} onClick={approve}>
                {busy ? "Провожу…" : "Одобрить"}
              </PrimaryButton>
            </div>
          </div>
        </AuraDialog>
      ) : null}
    </>
  );
}
