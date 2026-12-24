"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

type ProductStatus = "DRAFT" | "PUBLISHED" | "HIDDEN" | "ARCHIVED";
type Section = "overview" | "orders" | "products";
type Product = {
  id: string;
  name: string;
  slug: string;
  priceMinor: number;
  currency: string;
  category: string;
  status: ProductStatus;
  stock: number;
  materials: string;
  madeToOrder: boolean;
};
type OrderStatus =
  | "PLACED" | "CONFIRMED" | "IN_PROGRESS" | "READY_FOR_SHIPMENT"
  | "SHIPPED" | "DELIVERED" | "COMPLETED" | "CANCELLED";
type Order = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: string;
  paymentMethod: string;
  deliveryMethod: string;
  deliveryStatus: string;
  currency: string;
  subtotalMinor: number;
  deliveryMinor: number;
  totalMinor: number;
  deliveryCostPending: boolean;
  recipientName: string;
  customerEmail: string;
  customerPhone: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  postalCode: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  customerComment: string | null;
  createdAt: string;
  items: { id: string; productName: string; quantity: number; unitPriceMinor: number; currency: string }[];
  statusHistory: { id: string; status: OrderStatus; note: string | null; createdAt: string }[];
};
type Draft = {
  name: string;
  slug: string;
  description: string;
  price: string;
  currency: "RUB" | "KZT" | "BYN";
  category: string;
  status: ProductStatus;
  stock: string;
  materials: string;
  dimensions: string;
  weightGrams: string;
  madeToOrder: boolean;
};
const emptyDraft: Draft = {
  name: "", slug: "", description: "", price: "", currency: "RUB",
  category: "Украшения и аксессуары", status: "DRAFT", stock: "0",
  materials: "", dimensions: "", weightGrams: "", madeToOrder: false,
};
const statusLabels: Record<ProductStatus, string> = {
  DRAFT: "Черновик", PUBLISHED: "Опубликован", HIDDEN: "Скрыт", ARCHIVED: "В архиве",
};
const orderStatusLabels: Record<OrderStatus, string> = {
  PLACED: "Новый", CONFIRMED: "Подтверждён", IN_PROGRESS: "В работе",
  READY_FOR_SHIPMENT: "Готов к отправке", SHIPPED: "Отправлен",
  DELIVERED: "Доставлен", COMPLETED: "Завершён", CANCELLED: "Отменён",
};
const transitions: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["READY_FOR_SHIPMENT", "CANCELLED"],
  READY_FOR_SHIPMENT: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};
const paymentLabels: Record<string, string> = {
  BANK_CARD: "Банковская карта", SBP: "СБП", KASPI: "Kaspi", ERIP: "ЕРИП",
  E_WALLET: "Электронный кошелёк", CASH_ON_DELIVERY: "При получении",
  BANK_TRANSFER: "Банковский перевод",
};
const deliveryLabels: Record<string, string> = {
  RUSSIAN_POST: "Почта России", CDEK: "СДЭК", COURIER: "Курьер",
  PICKUP_POINT: "Пункт выдачи", SELF_PICKUP: "Самовывоз",
  KAZPOST: "Казпочта", BELPOCHTA: "Белпочта", OTHER: "Другая служба",
};
const categories = [
  "Украшения и аксессуары", "Декор и интерьер", "Одежда и текстиль",
  "Керамика и глина", "Свечи и ароматика", "Косметика handmade",
  "Игрушки и подарки", "Картины и искусство", "Кожаные изделия",
  "Индивидуальные изделия", "Разное",
];
const money = (minor: number, currency: string) =>
  (minor / 100).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) +
  " " + (currency === "RUB" ? "₽" : currency);
const dateTime = (value: string) =>
  new Date(value).toLocaleString("ru-RU", { dateStyle: "medium", timeStyle: "short" });

export default function AdminPage() {
  const [admin, setAdmin] = useState<{ email: string; displayName: string } | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [section, setSection] = useState<Section>("overview");
  const [orderFilter, setOrderFilter] = useState<"ALL" | OrderStatus>("ALL");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [bootstrapEnabled, setBootstrapEnabled] = useState(false);
  const [setupForm, setSetupForm] = useState({
    email: "", displayName: "", password: "", token: "",
  });

  async function load() {
    setLoading(true);
    setError("");
    try {
      const meResponse = await fetch("/api/admin/me", { cache: "no-store" });
      const meData = await meResponse.json().catch(() => ({}));
      if (!meResponse.ok) {
        setAdmin(null);
        setSetupRequired(Boolean(meData.setupRequired));
        setBootstrapEnabled(Boolean(meData.bootstrapEnabled));
        return;
      }

      setAdmin(meData.admin);
      setSetupRequired(false);
      setBootstrapEnabled(false);
      const [productsResponse, ordersResponse] = await Promise.all([
        fetch("/api/admin/products", { cache: "no-store" }),
        fetch("/api/admin/orders", { cache: "no-store" }),
      ]);
      if (!productsResponse.ok || !ordersResponse.ok) {
        throw new Error("Не удалось загрузить данные админ-панели.");
      }
      const [productsData, ordersData] = await Promise.all([
        productsResponse.json(), ordersResponse.json(),
      ]);
      setProducts(productsData.products ?? []);
      setOrders(ordersData.orders ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Ошибка загрузки данных.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Не удалось войти.");
        return;
      }
      setNotice("Вход выполнен.");
      await load();
    } catch {
      setError("Сервер не ответил. Проверьте подключение и повторите попытку.");
    } finally {
      setBusy(false);
    }
  }

  async function bootstrap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/bootstrap", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-setup-token": setupForm.token,
        },
        body: JSON.stringify({
          email: setupForm.email,
          displayName: setupForm.displayName,
          password: setupForm.password,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Не удалось создать администратора.");
        return;
      }
      setSetupForm({ email: "", displayName: "", password: "", token: "" });
      setNotice("Первая учётная запись создана. Выполнен вход.");
      await load();
    } catch {
      setError("Сервер не ответил. Проверьте подключение и повторите попытку.");
    } finally {
      setBusy(false);
    }
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const price = Number(draft.price);
    const stock = Number(draft.stock);
    const weight = draft.weightGrams === "" ? null : Number(draft.weightGrams);
    if (!Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0) {
      setError("Проверьте цену и остаток.");
      setBusy(false);
      return;
    }
    const payload = {
      name: draft.name,
      slug: draft.slug,
      description: draft.description,
      priceMinor: Math.round(price * 100),
      currency: draft.currency,
      category: draft.category,
      status: draft.status,
      stock,
      materials: draft.materials,
      dimensions: draft.dimensions,
      weightGrams: weight,
      madeToOrder: draft.madeToOrder,
    };
    try {
      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Не удалось сохранить товар.");
        return;
      }
      setDraft(emptyDraft);
      setNotice("Изделие сохранено.");
      await load();
    } catch {
      setError("Не удалось связаться с сервером.");
    } finally {
      setBusy(false);
    }
  }

  async function changeProductStatus(product: Product, status: ProductStatus) {
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/products/" + product.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Не удалось изменить статус изделия.");
        return;
      }
      setNotice("Статус изделия обновлён.");
      await load();
    } catch {
      setError("Не удалось связаться с сервером.");
    }
  }

  async function archiveProduct(product: Product) {
    if (!window.confirm("Переместить «" + product.name + "» в архив? Заказы и история продаж сохранятся.")) return;
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/products/" + product.id, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Не удалось архивировать изделие.");
        return;
      }
      setNotice("Изделие перемещено в архив.");
      await load();
    } catch {
      setError("Не удалось связаться с сервером.");
    }
  }

  async function changeOrderStatus(order: Order, status: OrderStatus) {
    if (status === order.status) return;
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/orders/" + order.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Не удалось изменить статус заказа.");
        return;
      }
      setNotice("Статус заказа " + order.orderNumber + " обновлён.");
      await load();
    } catch {
      setError("Не удалось связаться с сервером.");
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAdmin(null);
    setProducts([]);
    setOrders([]);
    setSection("overview");
    setNotice("");
  }

  const pendingOrders = orders.filter(order => order.status === "PLACED").length;
  const activeOrders = orders.filter(order => !["COMPLETED", "CANCELLED"].includes(order.status)).length;
  const publishedProducts = products.filter(product => product.status === "PUBLISHED").length;
  const visibleOrders = useMemo(
    () => orderFilter === "ALL" ? orders : orders.filter(order => order.status === orderFilter),
    [orders, orderFilter],
  );

  if (loading && !admin) {
    return <main className="admin-page"><div className="admin-loading">Загружаем админ-панель…</div></main>;
  }

  if (!admin) {
    return (
      <main className="admin-page">
        <form className="admin-login" onSubmit={setupRequired && bootstrapEnabled ? bootstrap : login}>
          <Link className="admin-brand" href="/">ТМ MiOla</Link>
          <p className="eyebrow">Управление магазином</p>
          {setupRequired ? (
            <>
              <h1>Первичная настройка</h1>
              <p className="admin-muted">Создайте первую учётную запись владельца магазина. Она получает полный доступ к панели управления.</p>
              {!bootstrapEnabled ? (
                <div className="admin-setup-help" role="status">
                  Первичная настройка пока выключена. В Render добавьте переменную <code>ADMIN_BOOTSTRAP_TOKEN</code> со случайным значением не короче 32 символов, затем откройте эту страницу снова.
                </div>
              ) : (
                <>
                  <label>Имя владельца<input value={setupForm.displayName} onChange={event => setSetupForm({ ...setupForm, displayName: event.target.value })} required minLength={2} maxLength={100} autoComplete="name" /></label>
                  <label>Email<input type="email" value={setupForm.email} onChange={event => setSetupForm({ ...setupForm, email: event.target.value })} required maxLength={254} autoComplete="email" /></label>
                  <label>Новый пароль<input type="password" value={setupForm.password} onChange={event => setSetupForm({ ...setupForm, password: event.target.value })} required minLength={14} maxLength={200} autoComplete="new-password" /></label>
                  <p className="admin-hint">Используйте уникальный пароль длиной от 14 символов.</p>
                  <label>Код первичной настройки<input type="password" value={setupForm.token} onChange={event => setSetupForm({ ...setupForm, token: event.target.value })} required minLength={32} autoComplete="off" /></label>
                  <button disabled={busy}>{busy ? "Создаём учётную запись…" : "Создать администратора"}</button>
                </>
              )}
            </>
          ) : (
            <>
              <h1>Вход в админ-панель</h1>
              <label>Email<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
              <label>Пароль<input name="password" type="password" autoComplete="current-password" required maxLength={200} /></label>
              <button disabled={busy}>{busy ? "Проверяем…" : "Войти"}</button>
            </>
          )}
          {error && <p className="admin-error" role="alert">{error}</p>}
          {notice && <p className="admin-success" role="status">{notice}</p>}
          <Link className="admin-back-link" href="/">Вернуться в магазин</Link>
        </form>
      </main>
    );
  }

  return (
    <main className="admin-page">
      <header className="admin-top">
        <Link className="admin-brand" href="/">ТМ MiOla</Link>
        <span className="admin-user">{admin.displayName} · {admin.email}</span>
        <button className="admin-logout" type="button" onClick={logout}>Выйти</button>
      </header>

      <div className="admin-workspace">
        <aside className="admin-sidebar" aria-label="Разделы админ-панели">
          <p className="eyebrow">Управление магазином</p>
          <nav className="admin-navigation">
            <button type="button" className={section === "overview" ? "active" : ""} aria-current={section === "overview" ? "page" : undefined} onClick={() => setSection("overview")}>Обзор</button>
            <button type="button" className={section === "orders" ? "active" : ""} aria-current={section === "orders" ? "page" : undefined} onClick={() => setSection("orders")}>Заказы <span>{pendingOrders}</span></button>
            <button type="button" className={section === "products" ? "active" : ""} aria-current={section === "products" ? "page" : undefined} onClick={() => setSection("products")}>Каталог</button>
          </nav>
          <p className="admin-sidebar-foot">Эталонный магазин<br />ТМ MiOla</p>
        </aside>

        <div className="admin-main">
          <div className="admin-page-heading">
            <div>
              <p className="eyebrow">Панель владельца</p>
              <h1>{section === "overview" ? "Обзор магазина" : section === "orders" ? "Заказы" : "Каталог изделий"}</h1>
            </div>
            <div className="admin-header-links"><Link href="/admin/studio" className="admin-store-link">✧ AI Studio</Link><Link href="/" className="admin-store-link">Открыть магазин ↗</Link></div>
          </div>

          {error && <p className="admin-error admin-notice" role="alert">{error}</p>}
          {notice && <p className="admin-success admin-notice" role="status">{notice}</p>}

          {section === "overview" && (
            <>
              <div className="admin-stats">
                <article className="admin-stat"><span>Все изделия</span><strong>{products.length}</strong><small>{publishedProducts} опубликовано</small></article>
                <article className="admin-stat"><span>Заказы в списке</span><strong>{orders.length}</strong><small>Последние 50 заказов</small></article>
                <article className="admin-stat"><span>Новые заказы</span><strong>{pendingOrders}</strong><small>Ожидают подтверждения</small></article>
                <article className="admin-stat"><span>В работе</span><strong>{activeOrders}</strong><small>Не завершены и не отменены</small></article>
              </div>
              <section className="admin-panel">
                <div className="admin-list-heading"><h2>Последние заказы</h2><button type="button" className="admin-text-button" onClick={() => setSection("orders")}>Все заказы →</button></div>
                {orders.length === 0 ? (
                  <p className="admin-empty">Заказов пока нет. Когда покупатель оформит заказ, он появится здесь.</p>
                ) : (
                  <div className="admin-recent-orders">
                    {orders.slice(0, 5).map(order => (
                      <button type="button" className="admin-recent-order" key={order.id} onClick={() => setSection("orders")}>
                        <span><strong>{order.orderNumber}</strong><small>{order.recipientName} · {dateTime(order.createdAt)}</small></span>
                        <span className={"admin-order-status status-" + order.status.toLowerCase()}>{orderStatusLabels[order.status]}</span>
                        <strong>{money(order.totalMinor, order.currency)}</strong>
                      </button>
                    ))}
                  </div>
                )}
              </section>
              <section className="admin-shortcuts">
                <button type="button" onClick={() => setSection("products")}><span>＋</span><strong>Добавить изделие</strong><small>Название, цена, остатки и описание</small></button>
                <button type="button" onClick={() => setSection("orders")}><span>↗</span><strong>Обработать заказы</strong><small>Подтверждение и изменение статусов</small></button>
              </section>
            </>
          )}

          {section === "orders" && (
            <section className="admin-panel">
              <div className="admin-list-heading admin-orders-heading">
                <div><h2>История заказов</h2><p>Изменение статуса записывается в историю заказа.</p></div>
                <select aria-label="Фильтр заказов" value={orderFilter} onChange={event => setOrderFilter(event.target.value as "ALL" | OrderStatus)}>
                  <option value="ALL">Все статусы</option>
                  {Object.entries(orderStatusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
              </div>
              {visibleOrders.length === 0 ? <p className="admin-empty">Заказов с таким статусом пока нет.</p> : (
                <div className="admin-order-list">
                  {visibleOrders.map(order => (
                    <article className="admin-order-card" key={order.id}>
                      <div className="admin-order-card-head">
                        <div><strong>{order.orderNumber}</strong><small>{dateTime(order.createdAt)}</small></div>
                        <span className={"admin-order-status status-" + order.status.toLowerCase()}>{orderStatusLabels[order.status]}</span>
                      </div>
                      <div className="admin-order-customer">
                        <strong>{order.recipientName}</strong>
                        <a href={"mailto:" + order.customerEmail}>{order.customerEmail}</a>
                        {order.customerPhone && <a href={"tel:" + order.customerPhone}>{order.customerPhone}</a>}
                        {(order.city || order.country || order.addressLine1) && <span>{[order.country, order.region, order.city, order.postalCode, order.addressLine1, order.addressLine2].filter(Boolean).join(", ")}</span>}
                      </div>
                      <div className="admin-order-items">
                        {order.items.map(item => <div key={item.id}><span>{item.productName} × {item.quantity}</span><strong>{money(item.unitPriceMinor * item.quantity, item.currency)}</strong></div>)}
                      </div>
                      {order.customerComment && <p className="admin-order-comment"><b>Комментарий покупателя:</b> {order.customerComment}</p>}
                      <div className="admin-order-meta">
                        <span>Оплата: {paymentLabels[order.paymentMethod] ?? order.paymentMethod} · {order.paymentStatus === "PAID" ? "Оплачено" : order.paymentStatus === "REFUNDED" ? "Возврат" : "Не оплачено"}</span>
                        <span>Доставка: {deliveryLabels[order.deliveryMethod] ?? order.deliveryMethod}</span>
                        <strong>{money(order.totalMinor, order.currency)}{order.deliveryCostPending ? " + доставка" : ""}</strong>
                      </div>
                      {order.statusHistory.length > 0 && (
                        <details className="admin-order-history">
                          <summary>История статусов ({order.statusHistory.length})</summary>
                          <ol>{order.statusHistory.map(event => <li key={event.id}><span>{orderStatusLabels[event.status]}</span><small>{dateTime(event.createdAt)}</small>{event.note && <p>{event.note}</p>}</li>)}</ol>
                        </details>
                      )}
                      <div className="admin-order-actions">
                        <label>Следующий статус
                          <select
                            aria-label={"Изменить статус заказа " + order.orderNumber}
                            value={order.status}
                            disabled={transitions[order.status].length === 0}
                            onChange={event => void changeOrderStatus(order, event.target.value as OrderStatus)}
                          >
                            <option value={order.status}>{orderStatusLabels[order.status]}</option>
                            {transitions[order.status].map(status => <option value={status} key={status}>{orderStatusLabels[status]}</option>)}
                          </select>
                        </label>
                        <small>После изменения покупатель увидит новый статус в личном кабинете.</small>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {section === "products" && (
            <>
              <section className="admin-panel">
                <h2>Новое изделие</h2>
                <form className="product-form" onSubmit={createProduct}>
                  <label>Название
                    <input value={draft.name} onChange={event => {
                      const name = event.target.value;
                      const generatedSlug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
                      setDraft({ ...draft, name, slug: draft.slug || generatedSlug });
                    }} required minLength={2} maxLength={140} />
                  </label>
                  <label>URL (латиница)
                    <input value={draft.slug} onChange={event => setDraft({ ...draft, slug: event.target.value })} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required maxLength={160} />
                  </label>
                  <label>Категория
                    <select value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value })}>
                      {categories.map(category => <option key={category}>{category}</option>)}
                    </select>
                  </label>
                  <div className="admin-field-pair">
                    <label>Цена
                      <input type="number" min="0" step="0.01" value={draft.price} onChange={event => setDraft({ ...draft, price: event.target.value })} required />
                    </label>
                    <label>Валюта
                      <select value={draft.currency} onChange={event => setDraft({ ...draft, currency: event.target.value as Draft["currency"] })}>
                        <option value="RUB">RUB · ₽</option><option value="KZT">KZT</option><option value="BYN">BYN</option>
                      </select>
                    </label>
                  </div>
                  <label>Остаток
                    <input type="number" min="0" step="1" value={draft.stock} onChange={event => setDraft({ ...draft, stock: event.target.value })} />
                  </label>
                  <label>Статус
                    <select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value as ProductStatus })}>
                      {Object.entries(statusLabels).filter(([value]) => value !== "ARCHIVED").map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                    </select>
                  </label>
                  <label>Материалы
                    <input value={draft.materials} onChange={event => setDraft({ ...draft, materials: event.target.value })} maxLength={1000} />
                  </label>
                  <label>Размеры
                    <input value={draft.dimensions} onChange={event => setDraft({ ...draft, dimensions: event.target.value })} maxLength={500} />
                  </label>
                  <label>Вес, граммы
                    <input type="number" min="0" step="1" value={draft.weightGrams} onChange={event => setDraft({ ...draft, weightGrams: event.target.value })} />
                  </label>
                  <label className="admin-checkbox-label"><input type="checkbox" checked={draft.madeToOrder} onChange={event => setDraft({ ...draft, madeToOrder: event.target.checked })} /> Изготавливается под заказ</label>
                  <label className="wide">Описание
                    <textarea rows={4} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} maxLength={10000} />
                  </label>
                  <div className="wide admin-form-actions"><button disabled={busy}>{busy ? "Сохраняем…" : "Сохранить изделие"}</button></div>
                </form>
              </section>
              <section className="admin-panel">
                <div className="admin-list-heading"><h2>Изделия ({products.length})</h2><span>В публичном каталоге — только опубликованные позиции</span></div>
                {products.length === 0 ? <p className="admin-empty">Каталог пока пуст. Добавьте первое изделие выше.</p> : (
                  <div className="admin-products">
                    {products.map(product => (
                      <article className="admin-product" key={product.id}>
                        <div>
                          <strong>{product.name}</strong>
                          <small>{product.category} · {money(product.priceMinor, product.currency)} · {product.madeToOrder ? "Под заказ" : "Остаток: " + product.stock}</small>
                        </div>
                        <label className="admin-product-status">
                          <span className="sr-only">Статус {product.name}</span>
                          <select value={product.status} onChange={event => void changeProductStatus(product, event.target.value as ProductStatus)}>
                            {Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                          </select>
                        </label>
                        {product.status !== "ARCHIVED" ? (
                          <button type="button" className="delete-product" onClick={() => void archiveProduct(product)}>В архив</button>
                        ) : <span className="admin-archived-label">Архив</span>}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
