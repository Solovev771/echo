import { ChevronRight, type LucideIcon } from "lucide-react";

const TONES = {
  amber: "bg-[var(--aura-amber)]/15 text-[#f0a65a]",
  neutral: "bg-white/8 text-[var(--aura-white)]/80",
  green: "bg-emerald-500/15 text-emerald-300",
  red: "bg-red-500/15 text-red-300",
} as const;

export function StatCard({
  icon: Icon,
  label,
  value,
  tone = "neutral",
  href,
  dense = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  tone?: keyof typeof TONES;
  href?: string;
  /** Phone warehouse lists: horizontal chip; keeps whole card ≥44px tall. */
  dense?: boolean;
}) {
  const body = (
    <>
      <span
        className={`flex shrink-0 items-center justify-center rounded-lg ${TONES[tone]} ${
          dense ? "size-8" : "size-9"
        }`}
      >
        <Icon className={dense ? "size-4" : "size-4.5"} aria-hidden />
      </span>
      <span className="w-full min-w-0 flex-1">
        <span
          className={`block leading-tight font-medium text-balance break-words text-[var(--aura-muted)] uppercase ${
            dense
              ? "truncate text-[9px] tracking-[0.04em]"
              : "text-[10px] tracking-[0.04em] min-[380px]:tracking-[0.1em] sm:truncate sm:tracking-[0.14em]"
          }`}
        >
          {label}
        </span>
        <span
          className={`block truncate font-semibold tabular-nums leading-tight ${
            dense ? "text-sm" : "text-base sm:text-lg"
          }`}
        >
          {value}
        </span>
      </span>
      {href ? (
        <ChevronRight
          className={`absolute size-4 shrink-0 text-[var(--aura-muted)] ${
            dense ? "top-2.5 right-2" : "top-3 right-3 sm:static"
          }`}
          aria-hidden
        />
      ) : null}
    </>
  );

  const className = dense
    ? "relative flex min-h-11 flex-row items-center gap-2 rounded-xl border border-white/10 bg-[#141210]/80 px-2.5 py-2"
    : "relative flex flex-col items-start gap-2 rounded-xl border border-white/10 bg-[#141210]/80 px-3 py-3 sm:flex-row sm:items-center sm:gap-3";

  if (href) {
    return (
      <a href={href} className={`stash-hit ${className}`}>
        {body}
      </a>
    );
  }
  return <div className={className}>{body}</div>;
}
