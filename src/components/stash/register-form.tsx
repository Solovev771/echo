"use client";

import { stashFetch } from "@/stash/client-fetch";
import { useState, type CSSProperties } from "react";
import { AuraPulse } from "@/components/stash/aura-pulse";

export type VenueSeat = {
  slug: string;
  name: string;
  address: string;
  taken: number;
  open: boolean;
};

const fieldStyle: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  background: "rgba(0,0,0,.5)",
  color: "#f5f5f5",
  border: "1px solid rgba(255,255,255,.15)",
  borderRadius: 12,
  padding: "12px",
  fontSize: 16,
};

export function RegisterForm({ venues, limit }: { venues: VenueSeat[]; limit: number }) {
  const open = venues.find((venue) => venue.open);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [venueSlug, setVenueSlug] = useState(open?.slug ?? "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const short = (value: string) => value.split("·").pop()?.trim() || value;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    try {
      const res = await stashFetch("/api/stash/register", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ name, email, password, venueSlug }),
        signal: ctrl.signal,
      });
      const raw = await res.text();
      let data: { ok?: boolean; error?: string } = {};
      try {
        data = raw ? (JSON.parse(raw) as { ok?: boolean; error?: string }) : {};
      } catch {
        setError("Сервер вернул ошибку. Обновите страницу и попробуйте снова.");
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Не удалось зарегистрироваться");
        setLoading(false);
        return;
      }
      window.location.assign("/stash");
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      setError(
        aborted
          ? "Сервер долго не отвечает. Включите Wi‑Fi или попробуйте позже."
          : "Не удалось связаться с сервером. Проверьте интернет и обновите страницу.",
      );
      setLoading(false);
    } finally {
      clearTimeout(timer);
    }
  }

  return (
    <div style={{ position: "relative" }}>
      {loading ? <AuraPulse label="Создаю вход…" /> : null}
      <div
        style={{
          maxWidth: 512,
          margin: "0 auto",
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "32px 16px",
          boxSizing: "border-box",
        }}
      >
        <p style={{ margin: "0 0 8px", textAlign: "center", letterSpacing: "0.28em", textTransform: "uppercase", color: "#d4782a", fontSize: 11 }}>
          HookahPlace
        </p>
        <h1 style={{ margin: "0 0 4px", textAlign: "center", fontSize: 30, fontWeight: 650, letterSpacing: "0.2em" }}>
          AURA
        </h1>
        <p style={{ margin: "0 0 32px", textAlign: "center", color: "#a8a8a8", fontSize: 14 }}>
          Склад · регистрация
        </p>
        <form
          onSubmit={onSubmit}
          style={{ display: "grid", gap: 16, borderRadius: 16, border: "1px solid rgba(255,255,255,.1)", background: "#121110", padding: 20 }}
        >
          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ color: "#a8a8a8", fontSize: 12 }}>Имя</span>
            <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" style={fieldStyle} />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ color: "#a8a8a8", fontSize: 12 }}>Email</span>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" style={fieldStyle} />
          </label>
          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ color: "#a8a8a8", fontSize: 12 }}>Пароль</span>
            <input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" style={fieldStyle} />
          </label>
          <fieldset style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 8 }}>
            <legend style={{ color: "#a8a8a8", fontSize: 12, marginBottom: 8 }}>Ваша точка</legend>
            {venues.map((venue) => {
              const active = venueSlug === venue.slug;
              return (
                <label
                  key={venue.slug}
                  style={{
                    display: "grid",
                    gap: 2,
                    borderRadius: 12,
                    border: active ? "1px solid rgba(212,120,42,.7)" : "1px solid rgba(255,255,255,.12)",
                    background: active ? "rgba(212,120,42,.14)" : "rgba(0,0,0,.35)",
                    padding: "12px",
                    opacity: venue.open ? 1 : 0.45,
                  }}
                >
                  <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14 }}>
                    <span>
                      <input
                        type="radio"
                        name="venue"
                        value={venue.slug}
                        checked={active}
                        disabled={!venue.open}
                        onChange={() => setVenueSlug(venue.slug)}
                        style={{ marginRight: 8 }}
                      />
                      {short(venue.name)}
                    </span>
                    <span style={{ color: "#a8a8a8", fontSize: 12 }}>
                      {venue.open ? `${venue.taken} из ${limit}` : "мест нет"}
                    </span>
                  </span>
                  <span style={{ color: "#a8a8a8", fontSize: 12, paddingLeft: 24 }}>{venue.address}</span>
                </label>
              );
            })}
          </fieldset>
          {venues.every((venue) => !venue.open) ? (
            <p style={{ margin: 0, color: "#a8a8a8", fontSize: 14 }}>
              На обеих точках уже по {limit} человека. Новое место открывает администратор.
            </p>
          ) : null}
          {error ? <p style={{ margin: 0, color: "#f87171", fontSize: 14 }}>{error}</p> : null}
          <button
            type="submit"
            disabled={loading || !venueSlug}
            style={{
              width: "100%",
              border: 0,
              borderRadius: 12,
              background: "#e86a17",
              color: "#111",
              padding: "12px",
              fontSize: 14,
              fontWeight: 650,
              opacity: loading || !venueSlug ? 0.6 : 1,
            }}
          >
            {loading ? "Создаю…" : "Зарегистрироваться"}
          </button>
          <p style={{ margin: 0, textAlign: "center", fontSize: 14 }}>
            <a href="/stash/login" style={{ color: "#d4782a" }}>
              Уже есть вход
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}
