import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/stash/change-password-form";
import { listVenuesForUser, requireUser } from "@/stash/access";
import { HOOKAH_MENU } from "@/stash/hookah-menu";
import { formatRub, formatShiftDate } from "@/stash/shift-parse";
import { formatSharePct, getKmPersonalStats } from "@/stash/shifts";

export const dynamic = "force-dynamic";

function money(n: number) {
  return formatRub(Math.round(n));
}

export default async function MyShiftsPage() {
  const user = await requireUser();
  if (!user) redirect("/stash/login");

  // Ensure KM membership exists before listing venues (no destructive rewrites).
  const { syncKmStaff } = await import("@/stash/ensure");
  await syncKmStaff();
  const venues = await listVenuesForUser(user);
  const venue = venues[0];
  if (!venue) {
    return (
      <div className="mx-auto max-w-lg space-y-4 px-1 py-6">
        <h1 className="text-2xl font-semibold">Моя отчётность</h1>
        <p className="text-sm text-[var(--aura-muted)]">
          Нет доступа к точке. Напишите админу — вас добавят на Широкую.
        </p>
        <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4">
          <h2 className="mb-3 text-sm font-semibold">Сменить пароль</h2>
          <ChangePasswordForm />
        </section>
      </div>
    );
  }

  const stats = await getKmPersonalStats(venue.id, user.name);

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">Привет, {stats.name}</h1>
            <p className="mt-1 text-sm text-[var(--aura-muted)]">
              Твоя отчётность по сменам. Склад — внизу «Склад» или кнопка справа. Если работали
              вдвоём — кальяны и сумма по меню делятся пополам.
            </p>
          </div>
          <a
            href={`/stash/${venue.slug}`}
            className="stash-hit inline-flex h-10 items-center rounded-xl border border-[var(--aura-amber)]/40 bg-[var(--aura-amber)]/10 px-3 text-sm text-[#f0a65a]"
          >
            К складу
          </a>
        </div>
      </header>

      {stats.shiftCount === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#121110]/85 px-5 py-10 text-center">
          <p className="font-semibold">Пока нет смен</p>
          <p className="mt-1 text-sm text-[var(--aura-muted)]">
            Когда админ сохранит закрытие смены с твоим именем — цифры появятся здесь.
          </p>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3">
            <Tile label="Смен" value={String(stats.shiftCount)} />
            <Tile label="Заработал" value={money(stats.totalSalaryRub)} accent />
            <Tile label="Кальянов" value={String(stats.totalHookahs)} />
            <Tile label="Сумма по меню" value={money(stats.totalMenuAmountRub)} />
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">
              Что продал
            </h2>
            {stats.items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Позиций нет</p>
            ) : (
              <ul className="divide-y divide-white/6 text-sm">
                {stats.items.map((item) => (
                  <li key={item.label} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block font-medium">{item.label}</span>
                      <span className="block text-[11px] text-[var(--aura-muted)]">
                        {item.qty} шт · {formatSharePct(item.share)}
                        {item.priceRub != null ? ` · ${money(item.priceRub)}/шт` : " · цена не в меню"}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-[#f0a65a]">
                      {money(item.amountRub)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">По сменам</h2>
            <ul className="divide-y divide-white/6 text-sm">
              {stats.shifts.map((s) => (
                <li key={s.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{formatShiftDate(s.shiftDate)}</span>
                    <span className="font-semibold tabular-nums text-[#f0a65a]">
                      {money(s.salaryRub)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--aura-muted)]">
                    {s.hookahShare} кал · меню {money(s.menuAmountRub)}
                    {s.kmOnShift > 1 ? ` · в смене ${s.kmOnShift} Км` : ""}
                  </p>
                  {s.topItems.length > 0 ? (
                    <p className="mt-0.5 text-[11px] text-[var(--aura-muted)]">
                      {s.topItems
                        .map((item) => `${item.label} ${item.qty}`)
                        .join(" · ")}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>

          <details className="rounded-2xl border border-white/10 bg-[#121110]/85 px-4 py-3">
            <summary className="cursor-pointer text-sm text-[var(--aura-muted)]">Цены меню</summary>
            <ul className="mt-3 space-y-1.5 text-sm">
              {HOOKAH_MENU.map((item) => (
                <li key={item.label} className="flex justify-between gap-3">
                  <span>{item.label}</span>
                  <span className="tabular-nums">{money(item.priceRub)}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4">
        <h2 className="mb-3 text-sm font-semibold">Сменить пароль</h2>
        <ChangePasswordForm />
      </section>
    </div>
  );
}

function Tile({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#121110]/85 px-3 py-3">
      <p className="text-[11px] text-[var(--aura-muted)]">{label}</p>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${accent ? "text-[#f0a65a]" : ""}`}>
        {value}
      </p>
    </div>
  );
}
