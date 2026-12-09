import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/stash/change-password-form";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { ShiftMonthTabs } from "@/components/stash/shift-month-tabs";
import { listVenuesForUser, requireUser } from "@/stash/access";
import { HOOKAH_MENU } from "@/stash/hookah-menu";
import { formatRub, formatShiftDate } from "@/stash/shift-parse";
import {
  formatMonthLabel,
  formatSharePct,
  loadKmStaffPage,
} from "@/stash/shifts";

export const dynamic = "force-dynamic";

type MyTab = "sales" | "shifts" | "account";

function money(n: number) {
  return formatRub(Math.round(n));
}

function resolveTab(raw: string | undefined | null): MyTab {
  if (raw === "shifts" || raw === "account" || raw === "sales") return raw;
  return "sales";
}

function tabHref(tab: MyTab, month: string) {
  return `/stash/my?tab=${tab}&month=${encodeURIComponent(month)}`;
}

export default async function MyShiftsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; tab?: string }>;
}) {
  const { month: monthParam, tab: tabParam } = await searchParams;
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

  const tab = resolveTab(tabParam);
  const { tabs: monthTabs, month, stats } = await loadKmStaffPage(
    venue.id,
    user.name,
    monthParam,
  );
  const monthLabel = formatMonthLabel(month);
  const avgSalaryRub =
    stats.shiftCount > 0 ? Math.round(stats.totalSalaryRub / stats.shiftCount) : 0;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">Привет, {stats.name}</h1>
            <p className="mt-1 text-sm text-[var(--aura-muted)]">
              Личный кабинет: продажи, смены и ЗП за {monthLabel.toLowerCase()}. Если работали
              вдвоём — полные позиции смены каждому.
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

      <nav
        className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#121110]/85 p-1"
        aria-label="Разделы кабинета"
      >
        {(
          [
            { id: "sales" as const, label: "Продажи" },
            { id: "shifts" as const, label: "Смены и ЗП" },
            { id: "account" as const, label: "Кабинет" },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <HardNavLink
              key={item.id}
              href={tabHref(item.id, month)}
              aria-current={active ? "page" : undefined}
              className={`stash-hit rounded-lg px-2 py-2.5 text-center text-sm font-medium ${
                active
                  ? "bg-[var(--aura-amber)]/20 text-[#f0a65a]"
                  : "text-[var(--aura-muted)] hover:text-[var(--aura-white)]"
              }`}
            >
              {item.label}
            </HardNavLink>
          );
        })}
      </nav>

      {tab !== "account" ? (
        <ShiftMonthTabs tabs={monthTabs} active={month} basePath={`/stash/my?tab=${tab}`} />
      ) : null}

      {tab === "sales" ? (
        stats.shiftCount === 0 ? (
          <EmptyMonth monthLabel={monthLabel} />
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3">
              <Tile label="Смен" value={String(stats.shiftCount)} />
              <Tile label="Кальянов" value={String(stats.totalHookahs)} />
              <Tile label="Сумма по меню" value={money(stats.totalMenuAmountRub)} accent />
              <Tile label="ЗП за месяц" value={money(stats.totalSalaryRub)} accent />
            </section>

            <section className="overflow-hidden rounded-2xl border border-[var(--aura-amber)]/35 bg-[#121110]/85">
              <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold text-[#f0a65a]">
                Мои продажи · что продал
              </h2>
              {stats.items.length === 0 ? (
                <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Позиций нет</p>
              ) : (
                <ul className="divide-y divide-white/6 text-sm">
                  {stats.items.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium">{item.label}</span>
                        <span className="block text-[11px] text-[var(--aura-muted)]">
                          {item.qty} шт · {formatSharePct(item.share)}
                          {item.priceRub != null
                            ? ` · ${money(item.priceRub)}/шт`
                            : " · цена не в меню"}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-[#f0a65a]">
                        {money(item.amountRub)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="border-t border-white/8 px-4 py-2.5 text-[11px] text-[var(--aura-muted)]">
                % — доля позиции в твоих чашах за месяц (сумма = 100%).
              </p>
            </section>
          </>
        )
      ) : null}

      {tab === "shifts" ? (
        stats.shiftCount === 0 ? (
          <EmptyMonth monthLabel={monthLabel} />
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3">
              <Tile label="Смен" value={String(stats.shiftCount)} />
              <Tile label="ЗП всего" value={money(stats.totalSalaryRub)} accent />
              <Tile label="Ср. за смену" value={money(avgSalaryRub)} accent />
              <Tile label="Кальянов" value={String(stats.totalHookahs)} />
            </section>

            <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
              <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">
                По сменам
              </h2>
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
                        {s.topItems.map((item) => `${item.label} ${item.qty}`).join(" · ")}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )
      ) : null}

      {tab === "account" ? (
        <div className="space-y-4">
          <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4">
            <h2 className="mb-1 text-sm font-semibold">Кабинет</h2>
            <p className="mb-3 text-sm text-[var(--aura-muted)]">
              {stats.name} · {venue.name}. Продажи и ЗП — во вкладках сверху.
            </p>
            <h3 className="mb-3 text-sm font-semibold">Сменить пароль</h3>
            <ChangePasswordForm />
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
        </div>
      ) : null}
    </div>
  );
}

function EmptyMonth({ monthLabel }: { monthLabel: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#121110]/85 px-5 py-10 text-center">
      <p className="font-semibold">Пока нет смен</p>
      <p className="mt-1 text-sm text-[var(--aura-muted)]">
        В {monthLabel.toLowerCase()} тебя ещё нет в отчётах — смени месяц или дождись закрытия
        смены.
      </p>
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
