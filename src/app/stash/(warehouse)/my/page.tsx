import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/stash/change-password-form";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { KmDayPanel } from "@/components/stash/km-day-panel";
import { ShiftMonthTabs } from "@/components/stash/shift-month-tabs";
import { listVenuesForUser, requireUser } from "@/stash/access";
import { HOOKAH_MENU } from "@/stash/hookah-menu";
import { formatRub } from "@/stash/shift-parse";
import { formatMonthLabel, loadKmStaffPage } from "@/stash/shifts";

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
              несколькими Км — полные позиции смены каждому. Выбирайте дни в календаре.
            </p>
            <p className="mt-0.5 text-[12px] text-[var(--aura-muted)] sm:hidden">
              {monthLabel} · календарь и ЗП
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
        <KmDayPanel
          month={month}
          monthLabel={monthLabel}
          shifts={stats.shifts}
          variant="my-sales"
        />
      ) : null}

      {tab === "shifts" ? (
        <KmDayPanel
          month={month}
          monthLabel={monthLabel}
          shifts={stats.shifts}
          variant="my-shifts"
        />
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
