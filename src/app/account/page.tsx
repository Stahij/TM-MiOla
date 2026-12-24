"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Order = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  deliveryMethod: string;
  totalMinor: number;
  deliveryCostPending: boolean;
  currency: string;
  createdAt: string;
  items: { productName: string; quantity: number; unitPriceMinor: number }[];
};
type Customer = {
  id: string;
  email: string;
  displayName: string;
  phone: string | null;
  role: "CUSTOMER" | "ADMIN";
  orders: Order[];
};

const statusLabels: Record<string, string> = {
  PLACED: "Принят",
  CONFIRMED: "Подтверждён",
  IN_PROGRESS: "В работе",
  READY_FOR_SHIPMENT: "Готов к отправке",
  SHIPPED: "Отправлен",
  DELIVERED: "Доставлен",
  COMPLETED: "Завершён",
  CANCELLED: "Отменён",
};
const money = (minor: number, currency: string) =>
  (minor / 100).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " " + (currency === "RUB" ? "₽" : currency);

export default function AccountPage() {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [mode, setMode] = useState<"login" | "register" | "admin">("login");
  const [form, setForm] = useState({ email: "", password: "", displayName: "", phone: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function loadCustomer() {
    const response = await fetch("/api/account/me", { cache: "no-store" });
    if (!response.ok) {
      setCustomer(null);
      setLoading(false);
      return;
    }
    const data = await response.json();
    if (data.customer.role === "ADMIN") {
      window.location.replace("/admin");
      return;
    }
    setCustomer(data.customer);
    setLoading(false);
  }

  useEffect(() => { void loadCustomer(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const endpoint = mode === "register" ? "/api/account/register" : "/api/account/login";
    const payload = mode === "register"
      ? form
      : { email: form.email, password: form.password, ...(mode === "admin" ? { access: "ADMIN" } : {}) };
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось выполнить вход.");
        return;
      }
      await loadCustomer();
    } catch {
      setError("Не удалось связаться с сервером. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch("/api/account/logout", { method: "POST" });
    setCustomer(null);
    setMode("login");
  }

  if (loading) return <main className="commerce-page"><div className="commerce-shell"><Link className="commerce-back" href="/">← В магазин</Link><h1>Личный кабинет</h1><p className="commerce-muted">Загружаем аккаунт…</p></div></main>;

  if (!customer) {
    return (
      <main className="commerce-page">
        <div className="commerce-shell">
          <Link className="commerce-back" href="/">← В магазин</Link>
          <section className="commerce-panel commerce-auth">
            <p className="eyebrow">Личный кабинет ТМ MiOla</p>
            <h1>{mode === "register" ? "Создать аккаунт" : mode === "admin" ? "Вход для администратора" : "Войти в аккаунт"}</h1>
            <p className="commerce-muted">Аккаунт нужен для оформления покупок и хранения истории заказов. Номер телефона можно не указывать.</p>
            <div className="commerce-tabs">
              <button type="button" className={mode === "login" || mode === "admin" ? "active" : ""} onClick={() => { setMode("login"); setError(""); }}>Вход</button>
              <button type="button" className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setError(""); }}>Регистрация</button>
              <button type="button" className={mode === "admin" ? "active" : ""} onClick={() => { setMode("admin"); setError(""); }}>Для администратора</button>
            </div>
            <form className="commerce-form" onSubmit={submit}>
              {mode === "register" && <>
                <label>Как к вам обращаться<input required minLength={2} maxLength={100} value={form.displayName} onChange={e => setForm({ ...form, displayName: e.target.value })} autoComplete="name" /></label>
                <label>Телефон <span>(необязательно)</span><input type="tel" maxLength={40} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} autoComplete="tel" /></label>
              </>}
              <label>Email<input type="email" required maxLength={254} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} autoComplete="email" /></label>
              <label>Пароль<input type="password" required minLength={mode === "register" ? 12 : 1} maxLength={200} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} autoComplete={mode === "register" ? "new-password" : "current-password"} />{mode === "register" && <span>Не менее 12 символов</span>}</label>
              {error && <p className="commerce-error" role="alert">{error}</p>}
              {mode === "admin" && <p className="commerce-muted">Введите выданные владельцем email и пароль. Создать административный аккаунт через эту страницу нельзя.</p>}
              <button className="commerce-primary" disabled={busy}>{busy ? "Проверяем…" : mode === "register" ? "Создать аккаунт" : mode === "admin" ? "Войти в админ-кабинет" : "Войти"}</button>
            </form>
            {mode !== "admin" && <p className="commerce-legal-note">Регистрируясь, вы соглашаетесь с условиями обработки персональных данных магазина. Перед публикацией магазина здесь должны быть размещены утверждённые юридические документы.</p>}
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="commerce-page">
      <div className="commerce-shell">
        <div className="commerce-page-head">
          <div><Link className="commerce-back" href="/">← В магазин</Link><p className="eyebrow">Личный кабинет</p><h1>Здравствуйте, {customer.displayName}</h1><p className="commerce-muted">{customer.email}{customer.phone ? " · " + customer.phone : ""}</p></div>
          <button className="commerce-quiet-button" onClick={logout}>Выйти</button>
        </div>
        <section className="commerce-panel">
          <div className="commerce-section-head"><h2>Мои заказы</h2><Link href="/catalog">Перейти в каталог</Link></div>
          {customer.orders.length === 0 ? <div className="commerce-empty"><h3>Заказов пока нет</h3><p>Когда вы оформите покупку, здесь появится её статус и состав.</p><Link className="commerce-primary-link" href="/catalog">Открыть каталог</Link></div> :
            <div className="commerce-orders">{customer.orders.map(order => <article className="commerce-order" key={order.id}>
              <div className="commerce-order-head"><strong>{order.orderNumber}</strong><span>{new Date(order.createdAt).toLocaleDateString("ru-RU")}</span><b>{statusLabels[order.status] || order.status}</b></div>
              <ul>{order.items.map((item, index) => <li key={order.id + "-" + index}>{item.productName} × {item.quantity}</li>)}</ul>
              <div className="commerce-order-total"><span>{order.deliveryCostPending ? "Доставка рассчитывается отдельно" : "Итого"}</span><strong>{money(order.totalMinor, order.currency)}</strong></div>
            </article>)}</div>
          }
        </section>
      </div>
    </main>
  );
}
