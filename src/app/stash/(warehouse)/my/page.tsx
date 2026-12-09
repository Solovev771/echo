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
      <div className="w-full max-w-5xl space-y-4 px-1 py-6">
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
    <div className="w-full max-w-5xl space-y-4 md:space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold md:text-3xl">Привет, {stats.name}</h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--aura-muted)]">
              Личный кабинет: продажи, смены и ЗП за {monthLabel.toLowerCase()}. На смене с
              несколькими Км — полные позиции смены каждому.
            </p>
          </div>
          <a
            href={`/stash/${venue.slug}`}
            className="stash-hit inline-flex h-11 min-w-[7.5rem] items-center justify-center rounded-xl border border-[var(--aura-amber)]/40 bg-[var(--aura-amber)]/10 px-3 text-sm text-[#f0a65a] md:h-10"
          >
            К складу
          </a>
        </div>
      </header>

      <div className="sticky top-14 z-20 -mx-4 space-y-2 border-b border-white/8 bg-[#0b0b0b]/92 px-4 py-2 backdrop-blur md:top-0 md:mx-0 md:rounded-xl md:border md:border-white/10 md:px-3">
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
                className={`stash-hit min-h-11 rounded-lg px-2 py-2.5 text-center text-sm font-medium md:min-h-10 ${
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
      </div>

      {tab === "sales" ? (
        stats.shiftCount === 0 ? (
          <EmptyMonth monthLabel={monthLabel} />
        ) : (
          <>
            <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Tile label="Смен" value={String(stats.shiftCount)} />
              <Tile label="Кальянов" value={String(stats.totalHookahs)} />
              <Tile label="Сумма по меню" value={money(stats.totalMenuAmountRub)} accent />
              <Tile label="ЗП за месяц" value={money(stats.totalSalaryRub)} accent />
            </section>

            <section className="overflow-hidden rounded-2xl border border-[var(--aura-amber)]/35 bg-[#121110]/85">
              <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-3 py-2.5 sm:px-4">
                <h2 className="text-sm font-semibold text-[#f0a65a]">Мои продажи · что продал</h2>
                <p className="text-[11px] text-[var(--aura-muted)]">{stats.items.length} поз</p>
              </div>
              {stats.items.length === 0 ? (
                <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Позиций нет</p>
              ) : (
                <ul className="grid sm:grid-cols-2 xl:grid-cols-3">
                  {stats.items.map((item) => (
                    <li
                      key={item.label}
                      className="border-b border-white/6 px-3 py-2 sm:px-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium leading-snug">
                            {item.label}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-[var(--aura-muted)]">
                            {item.qty} шт · {formatSharePct(item.share)}
                            {item.priceRub != null
                              ? ` · ${money(item.priceRub)}`
                              : " · нет в меню"}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-[#f0a65a]">
                          {money(item.amountRub)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/8">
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
              <p className="border-t border-white/8 px-3 py-2 text-[11px] text-[var(--aura-muted)] sm:px-4">
                % — доля позиции в твоих чашах за месяц. На смене с несколькими Км — полные позиции
                смены каждому.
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
            <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Tile label="Смен" value={String(stats.shiftCount)} />
              <Tile label="ЗП всего" value={money(stats.totalSalaryRub)} accent />
              <Tile label="Ср. за смену" value={money(avgSalaryRub)} accent />
              <Tile label="Кальянов" value={String(stats.totalHookahs)} />
            </section>

            <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
              <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-3 py-2.5 sm:px-4">
                <h2 className="text-sm font-semibold">По сменам</h2>
                <p className="text-[11px] text-[var(--aura-muted)]">{stats.shifts.length} см</p>
              </div>
              <ul className="grid divide-y divide-white/6 text-sm sm:grid-cols-2 sm:divide-y-0">
                {stats.shifts.map((s) => (
                  <li
                    key={s.id}
                    className="border-b border-white/6 px-3 py-2.5 sm:border-b sm:px-4"
                  >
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
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--aura-muted)]">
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
        <div className="grid gap-4 lg:grid-cols-2">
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
    <div className="rounded-xl border border-white/10 bg-[#121110]/85 px-2.5 py-2.5 sm:px-3">
      <p className="text-[11px] leading-tight text-[var(--aura-muted)]">{label}</p>
      <p
        className={`mt-1 text-base font-semibold tabular-nums sm:text-lg ${
          accent ? "text-[#f0a65a]" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}
