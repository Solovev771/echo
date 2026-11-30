"use client";

import { useState } from "react";
import { stashJson } from "@/stash/client-fetch";
import { ErrorText, Field, PrimaryButton, inputClass } from "@/components/stash/kit";

export function ChangePasswordForm() {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirmPassword, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setDone(false);
    try {
      const result = await stashJson<{ ok?: boolean; error?: string }>("/api/stash/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCurrent("");
      setNew("");
      setConfirm("");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Нет связи с сервером");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Текущий пароль">
        <input
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrent(e.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Новый пароль" hint="Минимум 8 символов">
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={newPassword}
          onChange={(e) => setNew(e.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Ещё раз новый">
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={confirmPassword}
          onChange={(e) => setConfirm(e.target.value)}
          className={inputClass}
        />
      </Field>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {done ? (
        <p className="text-sm text-[#f0a65a]" role="status">
          Пароль обновлён. В следующий раз входи с новым.
        </p>
      ) : null}
      <PrimaryButton type="submit" disabled={busy}>
        {busy ? "Сохраняю…" : "Сменить пароль"}
      </PrimaryButton>
    </form>
  );
}
