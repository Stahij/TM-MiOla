"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/account/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось отправить запрос.");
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
          <h1>Восстановление пароля</h1>
          <p className="commerce-muted">Укажите email, привязанный к аккаунту. Мы отправим одноразовую ссылку, действующую 30 минут.</p>
          <form className="commerce-form" onSubmit={submit}>
            <label>Email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
            {error && <p className="commerce-error" role="alert">{error}</p>}
            {message && <p className="commerce-success" role="status">{message}</p>}
            <button className="commerce-primary" disabled={busy}>{busy ? "Отправляем…" : "Отправить ссылку"}</button>
          </form>
        </section>
      </div>
    </main>
  );
}
