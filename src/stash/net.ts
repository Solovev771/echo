/**
 * Shared network budgets for high-latency paths (VPN, RU↔EU to Vercel arn1).
 * Prefer failing with a clear error over an infinite spinner.
 */
export const STASH_CLIENT_TIMEOUT_MS = 8_000;
export const TURSO_FETCH_MS = 8_000;
/** Cold migrate/seed may need longer; warm path returns much sooner. */
export const ENSURE_TIMEOUT_MS = 14_000;
/** Login form progressive enhancement: unlock the button + show retry. */
export const LOGIN_WAIT_MS = 12_000;
/** Top nav bar: offer refresh if the hard navigation stalls. */
export const NAV_STUCK_MS = 8_000;

export const SLOW_NET_HINT =
  "Сервер долго не отвечает. Обновите страницу, Wi‑Fi или запасной вход (VPN иногда режет путь до Европы).";
