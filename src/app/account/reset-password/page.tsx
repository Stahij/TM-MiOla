"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") || "");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirmation) {
      setError("Пароли не совпадают.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/account/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось изменить пароль.");
        return;
      }
      setMessage(data.message);
    } catch {
      setError("Не удалось связаться с сервером. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="commerce-page">
      <div className="commerce-shell">
        <Link className="commerce-back" href="/account">← Ко входу</Link>
        <section className="commerce-panel commerce-auth">
          <p className="eyebrow">Личный кабинет ТМ MiOla</p>
          <h1>Новый пароль</h1>
          {!token ? <p className="commerce-error" role="alert">В ссылке отсутствует токен восстановления. Запросите новую ссылку.</p> : (
            <form className="commerce-form" onSubmit={submit}>
              <label>Новый пароль<input type="password" required minLength={12} maxLength={200} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /><span>Не менее 12 символов</span></label>
              <label>Повторите пароль<input type="password" required minLength={12} maxLength={200} value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="new-password" /></label>
              {error && <p className="commerce-error" role="alert">{error}</p>}
              {message && <p className="commerce-success" role="status">{message}</p>}
              <button className="commerce-primary" disabled={busy || Boolean(message)}>{busy ? "Сохраняем…" : "Изменить пароль"}</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
