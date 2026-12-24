"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type CartItem = {
  id: string;
  quantity: number;
  unavailable: boolean;
  product: {
    id: string;
    name: string;
    slug: string;
    priceMinor: number;
    currency: string;
    stock: number;
    madeToOrder: boolean;
    images: { url: string; alt: string }[];
  };
};
type CartData = { items: CartItem[]; subtotalMinor: number; currency: string };
const paymentLabels: Record<string, string> = {
  BANK_CARD: "Банковская карта",
  SBP: "Система быстрых платежей",
  KASPI: "Kaspi",
  ERIP: "ЕРИП",
  E_WALLET: "Электронный кошелёк",
  CASH_ON_DELIVERY: "Оплата при получении",
  BANK_TRANSFER: "Банковский перевод",
};
const money = (minor: number, currency: string) =>
  (minor / 100).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " " + (currency === "RUB" ? "₽" : currency);

export default function CartPage() {
  const [cart, setCart] = useState<CartData>({ items: [], subtotalMinor: 0, currency: "RUB" });
  const [loggedIn, setLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [form, setForm] = useState({
    recipientName: "", phone: "", country: "", region: "", city: "", postalCode: "", addressLine1: "", addressLine2: "", comment: "",
    paymentMethod: "BANK_CARD", deliveryMethod: "CDEK",
  });

  async function refresh() {
    const [cartResponse, accountResponse] = await Promise.all([
      fetch("/api/cart", { cache: "no-store" }),
      fetch("/api/account/me", { cache: "no-store" }),
    ]);
    if (cartResponse.ok) setCart(await cartResponse.json());
    if (accountResponse.ok) {
      const account = await accountResponse.json();
      setLoggedIn(true);
      setForm(current => ({ ...current, recipientName: current.recipientName || account.customer.displayName, phone: current.phone || account.customer.phone || "" }));
    } else setLoggedIn(false);
    setLoading(false);
  }

  useEffect(() => { void refresh(); }, []);

  async function updateQuantity(item: CartItem, quantity: number) {
    setError("");
    const response = await fetch("/api/cart/items/" + item.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Не удалось обновить корзину.");
    await refresh();
  }

  async function removeItem(item: CartItem) {
    const response = await fetch("/api/cart/items/" + item.id, { method: "DELETE" });
    if (!response.ok) setError("Не удалось удалить изделие.");
    await refresh();
  }

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось оформить заказ.");
        return;
      }
      setSuccess(data.message + " Номер заказа: " + data.order.orderNumber);
      await refresh();
    } catch {
      setError("Сервер временно недоступен. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <main className="commerce-page"><div className="commerce-shell"><Link className="commerce-back" href="/">← В магазин</Link><h1>Корзина</h1><p className="commerce-muted">Загружаем корзину…</p></div></main>;

  return (
    <main className="commerce-page">
      <div className="commerce-shell">
        <Link className="commerce-back" href="/">← В магазин</Link>
        <p className="eyebrow">Ваш выбор</p>
        <h1>Корзина</h1>
        {success && <div className="commerce-success" role="status">{success} <Link href="/account">Перейти в аккаунт</Link></div>}
        {error && <p className="commerce-error" role="alert">{error}</p>}
        {cart.items.length === 0 ? (
          <section className="commerce-panel commerce-empty"><h2>Корзина пуста</h2><p>Добавьте понравившиеся изделия из каталога. Здесь появятся выбранные позиции и сумма.</p><Link className="commerce-primary-link" href="/catalog">Перейти в каталог</Link></section>
        ) : (
          <div className="commerce-cart-layout">
            <section className="commerce-panel">
              <div className="commerce-cart-items">{cart.items.map(item => <article className="commerce-cart-item" key={item.id}>
                <div className="commerce-cart-image">{item.product.images[0] ? <img src={item.product.images[0].url} alt={item.product.images[0].alt || item.product.name} /> : <span>MiOla</span>}</div>
                <div className="commerce-cart-info">
                  <h2>{item.product.name}</h2>
                  <strong>{money(item.product.priceMinor, item.product.currency)}</strong>
                  {item.unavailable && <p className="commerce-error">Изделие временно недоступно или остаток изменился.</p>}
                  <div className="commerce-quantity">
                    <button type="button" aria-label="Уменьшить количество" disabled={item.quantity <= 1} onClick={() => void updateQuantity(item, item.quantity - 1)}>−</button>
                    <span>{item.quantity}</span>
                    <button type="button" aria-label="Увеличить количество" disabled={!item.product.madeToOrder && item.quantity >= item.product.stock} onClick={() => void updateQuantity(item, item.quantity + 1)}>+</button>
                    <button type="button" className="commerce-remove" onClick={() => void removeItem(item)}>Удалить</button>
                  </div>
                </div>
                <strong className="commerce-line-total">{money(item.product.priceMinor * item.quantity, item.product.currency)}</strong>
              </article>)}</div>
              <div className="commerce-subtotal"><span>Стоимость изделий</span><strong>{money(cart.subtotalMinor, cart.currency)}</strong></div>
              <p className="commerce-muted commerce-small">Стоимость доставки не включена: мастерская подтвердит её после проверки адреса и способа доставки.</p>
            </section>

            <section className="commerce-panel commerce-checkout">
              <h2>Оформление заказа</h2>
              {!loggedIn ? <div className="commerce-login-required"><p>Для оформления покупки нужно войти или создать аккаунт. Корзина сохранится.</p><Link className="commerce-primary-link" href="/account">Войти / зарегистрироваться</Link></div> :
                <form className="commerce-form" onSubmit={checkout}>
                  <label>Получатель<input required minLength={2} maxLength={120} value={form.recipientName} onChange={e => setForm({ ...form, recipientName: e.target.value })} /></label>
                  <label>Телефон <span>(необязательно)</span><input type="tel" maxLength={40} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
                  <label>Способ доставки<select value={form.deliveryMethod} onChange={e => setForm({ ...form, deliveryMethod: e.target.value })}>
                    <option value="CDEK">СДЭК</option><option value="RUSSIAN_POST">Почта России</option><option value="COURIER">Курьер</option><option value="PICKUP_POINT">Пункт выдачи</option><option value="SELF_PICKUP">Самовывоз</option><option value="KAZPOST">Казпочта</option><option value="BELPOCHTA">Белпочта</option><option value="OTHER">Другая служба</option>
                  </select></label>
                  {form.deliveryMethod !== "SELF_PICKUP" && <>
                    <label>Страна<input required value={form.country} onChange={e => setForm({ ...form, country: e.target.value })} placeholder="Например, Казахстан" /></label>
                    <label>Область / регион<input value={form.region} onChange={e => setForm({ ...form, region: e.target.value })} /></label>
                    <label>Город<input required value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} /></label>
                    <label>Почтовый индекс<input value={form.postalCode} onChange={e => setForm({ ...form, postalCode: e.target.value })} /></label>
                    <label>Адрес<input required minLength={4} value={form.addressLine1} onChange={e => setForm({ ...form, addressLine1: e.target.value })} /></label>
                    <label>Квартира / уточнение<input value={form.addressLine2} onChange={e => setForm({ ...form, addressLine2: e.target.value })} /></label>
                  </>}
                  <label>Способ оплаты<select value={form.paymentMethod} onChange={e => setForm({ ...form, paymentMethod: e.target.value })}>{Object.entries(paymentLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                  <label>Комментарий к заказу<textarea rows={3} maxLength={2000} value={form.comment} onChange={e => setForm({ ...form, comment: e.target.value })} /></label>
                  <button className="commerce-primary" disabled={busy || cart.items.some(item => item.unavailable)}>{busy ? "Оформляем…" : "Подтвердить заказ"}</button>
                  <p className="commerce-legal-note">Заказ будет зарегистрирован в магазине. Выбор способа оплаты пока фиксируется для менеджера; автоматическое списание средств не выполняется. Итоговая стоимость доставки подтверждается отдельно.</p>
                </form>
              }
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
