/** Browser fetch that never hangs forever on flaky mobile/desktop networks. */
export async function stashFetch(
  url: string,
  init: RequestInit = {},
  timeoutMs = 12_000,
): Promise<Response> {
  const ctrl = new AbortController();
  const outer = init.signal;
  if (outer) {
    if (outer.aborted) ctrl.abort(outer.reason);
    else outer.addEventListener("abort", () => ctrl.abort(outer.reason), { once: true });
  }
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Сервер долго не отвечает. Обновите страницу или включите Wi‑Fi.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function stashJson<T extends { error?: string }>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 12_000,
): Promise<{ ok: true; data: T; status: number } | { ok: false; error: string; status: number }> {
  try {
    const res = await stashFetch(url, init, timeoutMs);
    const data = (await res.json().catch(() => ({}))) as T;
    if (!res.ok) {
      return { ok: false, error: data.error || "Не получилось, попробуйте ещё раз", status: res.status };
    }
    return { ok: true, data, status: res.status };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Нет связи с сервером",
      status: 0,
    };
  }
}
