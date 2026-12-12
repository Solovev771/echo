"use client";

import { useMemo, useState } from "react";
import { AuraDialog, Field } from "@/components/stash/kit";
import { stashFetch } from "@/stash/client-fetch";

type MixNoteView = {
  flavorId: string | null;
  name: string;
  brandName: string;
  grams: number;
};

type MixCard = {
  id: string;
  name: string;
  zone: string;
  character: string;
  profile: string;
  story: string;
  notes: MixNoteView[];
  status: "draft" | "menu";
  source: "shelf" | "model" | "auto";
};

type StockOption = {
  flavorId: string;
  brand: string;
  name: string;
  packGrams: number;
  grams: number;
};

type DraftLine = { key: string; flavorId: string; grams: string };

const SOURCE_LABEL = {
  shelf: "С полки",
  model: "Модель",
  auto: "Сама",
} as const;

function emptyLine(): DraftLine {
  return { key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, flavorId: "", grams: "5" };
}

function formatNote(note: MixNoteView) {
  const brand = note.brandName ? `${note.brandName} · ` : "";
  const grams = note.grams > 0 ? ` · ${note.grams} г` : "";
  return `${brand}${note.name}${grams}`;
}

export function MixStudio({
  venueSlug,
  admin,
  modelReady,
  mixAuto,
  mixPublish,
  mixes,
  stock,
}: {
  venueSlug: string;
  admin: boolean;
  modelReady: boolean;
  mixAuto: boolean;
  mixPublish: boolean;
  mixes: MixCard[];
  stock: StockOption[];
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [auto, setAuto] = useState(mixAuto);
  const [publish, setPublish] = useState(mixPublish);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [story, setStory] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([emptyLine(), emptyLine(), emptyLine()]);

  const stockById = useMemo(() => new Map(stock.map((s) => [s.flavorId, s])), [stock]);

  async function send(body: Record<string, unknown>, key: string) {
    setBusy(key);
    setError("");
    try {
      const res = await stashFetch("/api/stash/mixes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueSlug, ...body }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error || "Не получилось");
        return false;
      }
      window.location.reload();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Нет связи с сервером");
      return false;
    } finally {
      setBusy("");
    }
  }

  async function saveSettings(nextAuto: boolean, nextPublish: boolean) {
    const previous = { auto, publish };
    setAuto(nextAuto);
    setPublish(nextAuto ? nextPublish : false);
    setBusy("settings");
    setError("");
    try {
      const res = await stashFetch("/api/stash/mixes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueSlug,
          action: "settings",
          mixAuto: nextAuto,
          mixPublish: nextAuto && nextPublish,
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setAuto(previous.auto);
        setPublish(previous.publish);
        setError(data?.error || "Не получилось сохранить");
        return;
      }
      window.location.reload();
    } catch (err) {
      setAuto(previous.auto);
      setPublish(previous.publish);
      setError(err instanceof Error ? err.message : "Нет связи с сервером");
    } finally {
      setBusy("");
    }
  }

  function openCreate() {
    setEditingId(null);
    setName("");
    setStory("");
    setLines([emptyLine(), emptyLine(), emptyLine()]);
    setError("");
    setComposerOpen(true);
  }

  function openEdit(mix: MixCard) {
    setEditingId(mix.id);
    setName(mix.name);
    setStory(mix.story);
    const fromNotes = mix.notes
      .filter((n) => n.flavorId)
      .map((n) => ({
        key: `${n.flavorId}-${n.grams}`,
        flavorId: n.flavorId!,
        grams: String(n.grams > 0 ? n.grams : 5),
      }));
    setLines(fromNotes.length > 0 ? fromNotes : [emptyLine(), emptyLine()]);
    setError("");
    setComposerOpen(true);
  }

  async function submitComposer() {
    const payload = {
      name: name.trim(),
      story: story.trim() || undefined,
      lines: lines
        .filter((l) => l.flavorId)
        .map((l) => ({ flavorId: l.flavorId, grams: Math.round(Number(l.grams)) })),
    };
    if (!payload.name) {
      setError("Укажите название микса");
      return;
    }
    if (payload.lines.length === 0) {
      setError("Выберите позиции со склада и граммы");
      return;
    }
    const ok = await send(
      editingId
        ? { action: "update", mixId: editingId, ...payload }
        : { action: "create", ...payload },
      editingId ? `update-${editingId}` : "create",
    );
    if (ok) setComposerOpen(false);
  }

  function usedFlavorIds(exceptKey: string) {
    return new Set(lines.filter((l) => l.key !== exceptKey && l.flavorId).map((l) => l.flavorId));
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-3 md:p-4">
        <p className="text-sm font-medium">Состав со склада</p>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--aura-muted)]">
          Микс — это позиции с остатков точки и граммы на одну чашу. При «Списать чашу» эти граммы уходят со склада.
        </p>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-3 md:p-4">
        <p className="text-sm font-medium">Сама</p>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--aura-muted)]">
          {modelReady
            ? "Модель подключена. Раз в неделю она сама пишет микс и берёт только табак, который есть на точке (по 5 г на ноту)."
            : "Раз в неделю микс собирается сам из остатков точки (по 5 г на ноту). Когда на сервере появится ключ модели, текст будет писать она."}
        </p>
        {admin ? (
          <div className="mt-3 space-y-2">
            <Toggle
              on={auto}
              disabled={busy !== ""}
              label="Собирать самой раз в неделю"
              onClick={() => saveSettings(!auto, publish)}
            />
            <Toggle
              on={publish}
              disabled={!auto || busy !== ""}
              label="И сразу класть на меню гостей"
              onClick={() => saveSettings(auto, !publish)}
            />
          </div>
        ) : (
          <p className="mt-2 text-xs text-[var(--aura-muted)]">
            {auto ? "На этой точке она уже собирает сама." : "Автосбор включает администратор."}
          </p>
        )}
      </section>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          disabled={busy !== "" || stock.length === 0}
          onClick={openCreate}
          className="stash-hit flex h-11 flex-1 items-center justify-center rounded-xl border border-transparent bg-[var(--aura-glow)] text-sm font-semibold text-black transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
        >
          Собрать из склада
        </button>
        <button
          type="button"
          disabled={busy !== ""}
          onClick={() => send({ action: "generate" }, "generate")}
          className="stash-hit flex h-11 flex-1 items-center justify-center rounded-xl border border-transparent bg-white/10 text-sm font-medium transition hover:bg-white/15 disabled:opacity-60"
        >
          {busy === "generate" ? "Собираю…" : "Авто-микс"}
        </button>
      </div>
      {stock.length === 0 ? (
        <p className="text-sm text-[var(--aura-muted)]">На точке нет остатков — сначала заведите склад.</p>
      ) : null}
      {error && !composerOpen ? <p className="text-sm text-red-400">{error}</p> : null}

      {mixes.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#121110]/85 px-6 py-10 text-center">
          <p className="font-semibold">Пока пусто</p>
          <p className="mt-1 text-sm text-[var(--aura-muted)]">
            Соберите микс из позиций склада: выберите ароматы и граммы на чашу.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {mixes.map((mix) => {
            const canServe = mix.notes.some((n) => n.flavorId && n.grams > 0);
            return (
              <li key={mix.id} className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-[11px] tracking-[0.16em] text-[#f0a65a] uppercase">{mix.zone}</p>
                    <h2 className="mt-1 text-lg font-semibold break-words">{mix.name}</h2>
                  </div>
                  <span className="w-fit shrink-0 rounded-md bg-white/8 px-2 py-1 text-[11px] text-[var(--aura-muted)]">
                    {mix.status === "menu" ? "На меню" : "Черновик"} · {SOURCE_LABEL[mix.source]}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed">{mix.story}</p>
                <ul className="mt-3 space-y-1.5">
                  {mix.notes.map((note, i) => (
                    <li
                      key={`${mix.id}-${note.flavorId ?? note.name}-${i}`}
                      className="flex items-baseline justify-between gap-3 text-sm"
                    >
                      <span className="min-w-0 text-[var(--aura-white)]/85">{formatNote(note)}</span>
                      {!note.flavorId || note.grams <= 0 ? (
                        <span className="shrink-0 text-[11px] text-amber-400/90">без склада</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy !== "" || !canServe}
                    onClick={() => send({ action: "serve", mixId: mix.id }, `serve-${mix.id}`)}
                    className="stash-hit h-11 rounded-xl border border-transparent bg-[var(--aura-glow)]/90 px-3 text-sm font-semibold text-black transition hover:brightness-110 disabled:opacity-60 md:h-10"
                  >
                    {busy === `serve-${mix.id}` ? "Списываю…" : "Списать чашу"}
                  </button>
                  {mix.status === "draft" ? (
                    <button
                      type="button"
                      disabled={busy !== "" || stock.length === 0}
                      onClick={() => openEdit(mix)}
                      className="stash-hit h-11 rounded-xl border border-transparent bg-white/10 px-3 text-sm font-medium transition hover:bg-white/15 disabled:opacity-60 md:h-10"
                    >
                      Состав
                    </button>
                  ) : null}
                  {admin ? (
                    <>
                      {mix.status === "draft" ? (
                        <button
                          type="button"
                          disabled={busy !== ""}
                          onClick={() => send({ action: "publish", mixId: mix.id }, mix.id)}
                          className="stash-hit h-11 rounded-xl border border-transparent bg-white/10 px-3 text-sm font-medium transition hover:bg-white/15 disabled:opacity-60 md:h-10"
                        >
                          На меню
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy !== ""}
                          onClick={() => send({ action: "hide", mixId: mix.id }, mix.id)}
                          className="stash-hit h-11 rounded-xl border border-transparent bg-white/10 px-3 text-sm font-medium transition hover:bg-white/15 disabled:opacity-60 md:h-10"
                        >
                          Снять с меню
                        </button>
                      )}
                      {mix.status === "draft" ? (
                        <button
                          type="button"
                          disabled={busy !== ""}
                          onClick={() => send({ action: "remove", mixId: mix.id }, `remove-${mix.id}`)}
                          className="stash-hit h-11 rounded-xl border border-transparent px-3 text-sm text-[var(--aura-muted)] transition hover:bg-white/8 hover:text-red-300 disabled:opacity-60 md:h-10"
                        >
                          Удалить
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AuraDialog
        open={composerOpen}
        onOpenChange={setComposerOpen}
        title={editingId ? "Состав микса" : "Микс со склада"}
        description="Только позиции с остатком на точке. Укажите граммы на одну чашу."
      >
        <div className="space-y-3">
          <Field label="Название">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              placeholder="Например, Берег"
              className="h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm outline-none focus:border-[var(--aura-glow)]/50"
            />
          </Field>
          <Field label="Состав" hint="Каждая строка — аромат со склада и граммы">
            <div className="space-y-2">
              {lines.map((line) => {
                const taken = usedFlavorIds(line.key);
                const options = stock.filter((s) => s.flavorId === line.flavorId || !taken.has(s.flavorId));
                const selected = stockById.get(line.flavorId);
                return (
                  <div key={line.key} className="flex gap-2">
                    <select
                      value={line.flavorId}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) => (l.key === line.key ? { ...l, flavorId: e.target.value } : l)),
                        )
                      }
                      className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-2 text-sm outline-none"
                    >
                      <option value="">Позиция…</option>
                      {options.map((s) => (
                        <option key={s.flavorId} value={s.flavorId}>
                          {s.brand} · {s.name}
                          {s.packGrams ? ` · ${s.packGrams}г` : ""} · ост. {s.grams}г
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={selected ? Math.min(100, selected.grams) : 100}
                      value={line.grams}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) => (l.key === line.key ? { ...l, grams: e.target.value } : l)),
                        )
                      }
                      className="h-11 w-20 shrink-0 rounded-xl border border-white/10 bg-black/40 px-2 text-sm tabular-nums outline-none"
                      aria-label="Граммы"
                    />
                    <button
                      type="button"
                      onClick={() => setLines((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.key !== line.key)))}
                      className="h-11 shrink-0 rounded-xl px-2 text-sm text-[var(--aura-muted)] hover:bg-white/8"
                      aria-label="Убрать строку"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
              {lines.length < 8 ? (
                <button
                  type="button"
                  onClick={() => setLines((prev) => [...prev, emptyLine()])}
                  className="stash-hit flex h-11 w-full items-center justify-center rounded-xl border border-dashed border-white/15 text-sm text-[var(--aura-muted)] transition hover:border-white/25 hover:text-[var(--aura-white)]"
                >
                  + Позиция
                </button>
              ) : null}
            </div>
          </Field>
          <Field label="Текст (необязательно)">
            <textarea
              value={story}
              onChange={(e) => setStory(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Коротко, тихим голосом"
              className="w-full resize-none rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none focus:border-[var(--aura-glow)]/50"
            />
          </Field>
          {error && composerOpen ? <p className="text-sm text-red-400">{error}</p> : null}
          <button
            type="button"
            disabled={busy !== ""}
            onClick={submitComposer}
            className="flex h-11 w-full items-center justify-center rounded-xl bg-[var(--aura-glow)] text-sm font-semibold text-black transition hover:brightness-110 disabled:opacity-60"
          >
            {busy.startsWith("create") || busy.startsWith("update")
              ? "Сохраняю…"
              : editingId
                ? "Сохранить состав"
                : "Создать микс"}
          </button>
        </div>
      </AuraDialog>
    </div>
  );
}

function Toggle({
  on,
  disabled,
  label,
  onClick,
}: {
  on: boolean;
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-left text-sm disabled:opacity-50"
    >
      <span>{label}</span>
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-[var(--aura-glow)]" : "bg-white/15"}`}
      >
        <span
          className={`absolute top-0.5 size-5 rounded-full bg-black transition ${on ? "left-5" : "left-0.5"}`}
        />
      </span>
    </button>
  );
}
