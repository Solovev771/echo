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
      <div className="w-full space-y-4 px-1 py-6">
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
  const maxItemQty = Math.max(...stats.items.map((i) => i.qty), 1);

  return (
    <div className="w-full space-y-3 md:space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold leading-tight sm:text-2xl md:text-3xl">
              Привет, {stats.name}
            </h1>
            <p className="mt-0.5 hidden max-w-2xl text-sm text-[var(--aura-muted)] sm:block">
              Личный кабинет: продажи, смены и ЗП за {monthLabel.toLowerCase()}. На смене с
              несколькими Км — полные позиции смены каждому.
            </p>
            <p className="mt-0.5 text-[12px] text-[var(--aura-muted)] sm:hidden">
              {monthLabel} · продажи и ЗП
            </p>
          </div>
          <a
            href={`/stash/${venue.slug}`}
            className="stash-hit inline-flex h-11 min-w-[7rem] items-center justify-center rounded-xl border border-[var(--aura-amber)]/40 bg-[var(--aura-amber)]/10 px-3 text-sm text-[#f0a65a] md:h-10"
          >
            К складу
          </a>
        </div>
      </header>

      <div className="sticky top-14 z-20 -mx-4 space-y-1.5 border-b border-white/8 bg-[#0b0b0b]/92 px-4 py-1.5 backdrop-blur md:top-0 md:mx-0 md:space-y-2 md:rounded-xl md:border md:border-white/10 md:px-3 md:py-2">
        <nav
          className="grid grid-cols-3 gap-0.5 rounded-xl border border-white/10 bg-[#121110]/85 p-0.5"
          aria-label="Разделы кабинета"
        >
          {(
            [
              { id: "sales" as const, label: "Продажи", short: "Продажи" },
              { id: "shifts" as const, label: "Смены и ЗП", short: "Смены" },
              { id: "account" as const, label: "Кабинет", short: "Кабинет" },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <HardNavLink
                key={item.id}
                href={tabHref(item.id, month)}
                aria-current={active ? "page" : undefined}
                className={`stash-hit min-h-10 rounded-lg px-1.5 py-2 text-center text-[13px] font-medium sm:px-2 sm:text-sm md:min-h-10 ${
                  active
                    ? "bg-[var(--aura-amber)]/20 text-[#f0a65a]"
                    : "text-[var(--aura-muted)] hover:text-[var(--aura-white)]"
                }`}
              >
                <span className="sm:hidden">{item.short}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </HardNavLink>
            );
          })}
        </nav>

        {tab !== "account" ? (
          <ShiftMonthTabs tabs={monthTabs} active={month} basePath={`/stash/my?tab=${tab}`} />
        ) : null}
      </div>

      {tab === "sales" ? (
        stats.shiftCount === 0 ? (
          <EmptyMonth monthLabel={monthLabel} />
        ) : (
          <>
            <section className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
              <Tile label="Смен" value={String(stats.shiftCount)} />
              <Tile label="Кальянов" value={String(stats.totalHookahs)} />
              <Tile label="Меню" value={money(stats.totalMenuAmountRub)} accent />
              <Tile label="ЗП" value={money(stats.totalSalaryRub)} accent />
            </section>

            <section className="overflow-hidden rounded-2xl border border-[var(--aura-amber)]/35 bg-[#121110]/85">
              <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-2.5 py-2 sm:px-4 sm:py-2.5">
                <h2 className="text-sm font-semibold text-[#f0a65a]">Мои продажи</h2>
                <p className="text-[11px] text-[var(--aura-muted)]">{stats.items.length} поз</p>
              </div>
              {stats.items.length === 0 ? (
                <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Позиций нет</p>
              ) : (
                <ul className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4">
                  {stats.items.map((item) => (
                    <li
                      key={item.label}
                      className="min-w-0 border-b border-r border-white/6 px-2 py-1.5 sm:px-3 sm:py-2"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium leading-snug sm:text-sm">
                            {item.label}
                          </span>
                          <span className="mt-0.5 block text-[10px] leading-snug text-[var(--aura-muted)] sm:text-[11px]">
                            {item.qty} · {formatSharePct(item.share)}
                            {item.priceRub != null ? ` · ${money(item.priceRub)}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-[13px] font-semibold whitespace-nowrap tabular-nums text-[#f0a65a] sm:text-sm">
                          {money(item.amountRub)}
                        </span>
                      </div>
                      <div className="mt-1 h-0.5 overflow-hidden rounded-full bg-white/8 sm:mt-1.5 sm:h-1">
                        <div
                          className="h-full rounded-full bg-[#f0a65a]/75"
                          style={{
                            width: `${Math.max(4, (item.qty / maxItemQty) * 100)}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="border-t border-white/8 px-2.5 py-1.5 text-[10px] text-[var(--aura-muted)] sm:px-4 sm:text-[11px]">
                % — доля в твоих чашах. Несколько Км на смене — полные позиции каждому.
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
            <section className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
              <Tile label="Смен" value={String(stats.shiftCount)} />
              <Tile label="ЗП всего" value={money(stats.totalSalaryRub)} accent />
              <Tile label="Ср. смена" value={money(avgSalaryRub)} accent />
              <Tile label="Кальянов" value={String(stats.totalHookahs)} />
            </section>

            <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
              <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-2.5 py-2 sm:px-4 sm:py-2.5">
                <h2 className="text-sm font-semibold">По сменам</h2>
                <p className="text-[11px] text-[var(--aura-muted)]">{stats.shifts.length} см</p>
              </div>
              <ul className="grid grid-cols-1 text-sm sm:grid-cols-2 xl:grid-cols-3">
                {stats.shifts.map((s) => (
                  <li
                    key={s.id}
                    className="min-w-0 border-b border-white/6 px-2.5 py-1.5 sm:border-r sm:px-4 sm:py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{formatShiftDate(s.shiftDate)}</span>
                      <span className="font-semibold whitespace-nowrap tabular-nums text-[#f0a65a]">
                        {money(s.salaryRub)}
                      </span>
                    </div>
                    <p className="mt-0 text-[10px] leading-tight text-[var(--aura-muted)] sm:text-[11px]">
                      {s.hookahShare} кал · {money(s.menuAmountRub)}
                      {s.kmOnShift > 1 ? ` · ${s.kmOnShift} Км` : ""}
                      {s.topItems.length > 0
                        ? ` · ${s.topItems
                            .slice(0, 2)
                            .map((item) => `${item.label} ${item.qty}`)
                            .join(", ")}`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )
      ) : null}

      {tab === "account" ? (
        <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
          <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4">
            <h2 className="mb-1 text-sm font-semibold">Кабинет</h2>
            <p className="mb-3 text-sm text-[var(--aura-muted)]">
              {stats.name} · {venue.name}. Продажи и ЗП — во вкладках сверху.
            </p>
            <h3 className="mb-3 text-sm font-semibold">Сменить пароль</h3>
            <ChangePasswordForm />
          </section>
          <details className="rounded-2xl border border-white/10 bg-[#121110]/85 px-4 py-3">
            <summary className="stash-hit -mx-1 min-h-11 cursor-pointer rounded-lg px-1 text-sm text-[var(--aura-muted)]">
              Цены меню
            </summary>
            <ul className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
              {HOOKAH_MENU.map((item) => (
                <li key={item.label} className="flex justify-between gap-3">
                  <span>{item.label}</span>
                  <span className="whitespace-nowrap tabular-nums">{money(item.priceRub)}</span>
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
    <div className="min-w-0 rounded-xl border border-white/10 bg-[#121110]/85 px-2 py-2 sm:px-3 sm:py-2.5">
      <p className="text-[10px] leading-tight text-[var(--aura-muted)] sm:text-[11px]">{label}</p>
      <p
        className={`mt-0.5 max-w-full overflow-hidden text-sm font-semibold text-ellipsis whitespace-nowrap tabular-nums sm:mt-1 sm:text-base md:text-lg ${
          accent ? "text-[#f0a65a]" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}
