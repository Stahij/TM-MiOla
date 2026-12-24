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
type AuthStep = "identify" | "customer-password" | "register" | "staff-pin" | "staff-totp";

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
  const [step, setStep] = useState<AuthStep>("identify");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [socialMessage, setSocialMessage] = useState("");
  const [linkingMax, setLinkingMax] = useState(false);

  async function loadCustomer() {
    try {
      const staffResponse = await fetch("/api/staff/auth/me", { cache: "no-store" });
      if (staffResponse.ok) {
        window.location.replace("/admin");
        return;
      }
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
    } catch {
      setCustomer(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadCustomer(); }, []);

  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("social");
    const messages: Record<string, string> = {
      unavailable: "Вход через Telegram пока не настроен. Используйте email и пароль.",
      failed: "Не удалось подтвердить вход через Telegram. Повторите попытку.",
      "link-required": "Сначала войдите или зарегистрируйтесь по email, затем подключите Telegram в личном кабинете.",
      "already-linked": "Этот Telegram уже привязан к другому аккаунту.",
      linked: "Telegram успешно подключён к вашему аккаунту.",
      "signed-in": "Вход через Telegram выполнен.",
      forbidden: "Социальная авторизация доступна только покупателям.",
      "vk-unavailable": "Вход через VK ID пока не настроен. Используйте email и пароль.",
      "vk-failed": "Не удалось подтвердить вход через VK ID. Повторите попытку.",
      "vk-link-required": "Сначала войдите или зарегистрируйтесь по email, затем подключите VK ID в личном кабинете.",
      "vk-linked": "VK ID успешно подключён к вашему аккаунту.",
      "vk-signed-in": "Вход через VK ID выполнен.",
      "max-unavailable": "Вход через MAX пока не настроен. Используйте другой способ входа.",
      "max-failed": "Не удалось подтвердить вход через MAX. Повторите попытку.",
      "max-link-required": "Этот профиль MAX ещё не привязан. Войдите по email и подключите MAX в личном кабинете.",
    };
    if (result && messages[result]) setSocialMessage(messages[result]);
  }, []);

  function continueFromIdentifier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const value = identifier.trim();
    if (/^\d{4}$/.test(value)) {
      setStep("staff-pin");
      return;
    }
    if (value.length < 3 || value.length > 254) {
      setError("Введите email, телефон или четырёхзначный логин сотрудника.");
      return;
    }
    setStep("customer-password");
  }

  async function customerLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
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

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: identifier.trim(), password, displayName, phone }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось создать аккаунт.");
        return;
      }
      await loadCustomer();
    } catch {
      setError("Не удалось связаться с сервером. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  async function staffLogin(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/staff/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login: identifier.trim(),
          ...(pin ? { pin } : {}),
          ...(totp ? { totp } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось выполнить вход сотрудника.");
        if (data.code === "TOTP_ENROLLMENT_REQUIRED") {
          setError("Яндекс Ключ ещё не активирован для этой учётной записи. Обратитесь к владельцу магазина.");
        }
        return;
      }
      window.location.replace("/admin");
    } catch {
      setError("Не удалось связаться с сервером. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  function startMaxSignIn() {
    const configuredUrl = process.env.NEXT_PUBLIC_MAX_BOT_DEEPLINK;
    if (!configuredUrl) {
      setSocialMessage("Вход через MAX пока не настроен.");
      return;
    }
    try {
      const target = new URL(configuredUrl);
      target.searchParams.set("startapp", "signin");
      window.location.assign(target.toString());
    } catch {
      setSocialMessage("Некорректная ссылка мини-приложения MAX. Обратитесь к владельцу магазина.");
    }
  }

  async function startMaxLink() {
    const configuredUrl = process.env.NEXT_PUBLIC_MAX_BOT_DEEPLINK;
    if (!configuredUrl) {
      setSocialMessage("Ссылка мини-приложения MAX ещё не настроена.");
      return;
    }
    setLinkingMax(true);
    try {
      const response = await fetch("/api/account/social/max/link", { method: "POST", cache: "no-store" });
      const data = await response.json() as { startParam?: string; error?: string };
      if (!response.ok || !data.startParam) {
        setSocialMessage(data.error || "Не удалось создать защищённую ссылку для MAX.");
        return;
      }
      const target = new URL(configuredUrl);
      target.searchParams.set("startapp", data.startParam);
      window.location.assign(target.toString());
    } catch {
      setSocialMessage("Не удалось создать ссылку для MAX. Попробуйте ещё раз.");
    } finally {
      setLinkingMax(false);
    }
  }

  async function logout() {
    const endpoint = customer?.role === "ADMIN" ? "/api/account/logout" : "/api/account/logout";
    await fetch(endpoint, { method: "POST" });
    setCustomer(null);
    setStep("identify");
    setIdentifier("");
    setPassword("");
  }

  function resetAuth() {
    setStep("identify");
    setIdentifier("");
    setPassword("");
    setPin("");
    setTotp("");
    setError("");
  }

  if (loading) return <main className="commerce-page"><div className="commerce-shell"><Link className="commerce-back" href="/">← В магазин</Link><h1>Личный кабинет</h1><p className="commerce-muted">Загружаем аккаунт…</p></div></main>;

  if (!customer) {
    return (
      <main className="commerce-page">
        <div className="commerce-shell">
          <Link className="commerce-back" href="/">← В магазин</Link>
          <section className="commerce-panel commerce-auth-layout">
            <aside className="commerce-auth-art" aria-label="Творческая мастерская ТМ MiOla">
              <div className="commerce-auth-brandmark" aria-hidden="true">♡</div>
              <div className="commerce-auth-illustration" aria-hidden="true">
                <span className="auth-thread auth-thread-one" />
                <span className="auth-thread auth-thread-two" />
                <span className="auth-flower auth-flower-one">✿</span>
                <span className="auth-flower auth-flower-two">❀</span>
                <span className="auth-needle">╱</span>
              </div>
              <div className="commerce-auth-art-caption"><strong>Творческая мастерская</strong><span>ТМ MiOla</span></div>
            </aside>
            <div className="commerce-auth commerce-auth-content">
              <p className="eyebrow">Личный кабинет ТМ MiOla</p>
              <h1>{step === "register" ? "Создать аккаунт" : step === "staff-pin" ? "Подтверждение входа" : step === "staff-totp" ? "Подтверждение входа" : step === "customer-password" ? "Войти в аккаунт" : "Добро пожаловать"}</h1>
              {(step === "identify" || step === "register") && (
                <div className="commerce-tabs" role="tablist" aria-label="Вход или регистрация">
                  <button type="button" role="tab" aria-selected={step !== "register"} className={step !== "register" ? "active" : ""} onClick={resetAuth}>Вход</button>
                  <button type="button" role="tab" aria-selected={step === "register"} className={step === "register" ? "active" : ""} onClick={() => { setStep("register"); setError(""); setIdentifier(""); setPassword(""); }}>Регистрация</button>
                </div>
              )}
            <p className="commerce-muted">
              {step === "identify" && "Введите email, телефон или логин. Система определит тип аккаунта и откроет соответствующий способ входа."}
              {step === "customer-password" && "Вход покупателя по email или телефону и паролю."}
              {step === "register" && "Создайте аккаунт покупателя. Телефон можно не указывать."}
              {step === "staff-pin" && "Введите шестизначный PIN, выданный владельцем. Если этот этап отключён в политике доступа, его можно пропустить."}
              {step === "staff-totp" && "Введите код из Яндекс Ключа. Если второй фактор отключён индивидуальной политикой, поле можно оставить пустым."}
            </p>

            {step === "identify" && (
              <form className="commerce-form" onSubmit={continueFromIdentifier}>
                <label>Email, телефон или логин
                  <input required value={identifier} onChange={e => setIdentifier(e.target.value)} autoComplete="username" inputMode="text" maxLength={254} />
                </label>
                {error && <p className="commerce-error" role="alert">{error}</p>}
                <button className="commerce-primary">Продолжить</button>
                <a className="commerce-quiet-button" href="/api/account/social/telegram/start">Продолжить с Telegram</a>
                <a className="commerce-quiet-button" href="/api/account/social/vk/start">Продолжить с VK ID</a>
                {process.env.NEXT_PUBLIC_MAX_BOT_DEEPLINK && <button type="button" className="commerce-quiet-button" onClick={startMaxSignIn}>Продолжить с MAX</button>}
                {socialMessage && <p className="commerce-muted" role="status">{socialMessage}</p>}
              </form>
            )}

            {step === "customer-password" && (
              <form className="commerce-form" onSubmit={customerLogin}>
                <label>Email или телефон<input value={identifier} readOnly /></label>
                <label>Пароль<input type="password" required minLength={1} maxLength={200} value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
                {error && <p className="commerce-error" role="alert">{error}</p>}
                <button className="commerce-primary" disabled={busy}>{busy ? "Проверяем…" : "Войти"}</button>
                <a className="commerce-quiet-button" href="/api/account/social/telegram/start">Войти через Telegram</a>
                <a className="commerce-quiet-button" href="/api/account/social/vk/start">Войти через VK ID</a>
                {process.env.NEXT_PUBLIC_MAX_BOT_DEEPLINK && <button type="button" className="commerce-quiet-button" onClick={startMaxSignIn}>Войти через MAX</button>}
                {socialMessage && <p className="commerce-muted" role="status">{socialMessage}</p>}
                <Link className="commerce-back" href="/account/forgot-password">Забыли пароль?</Link>
                <button type="button" className="commerce-quiet-button" onClick={resetAuth}>Назад</button>
              </form>
            )}

            {step === "register" && (
              <form className="commerce-form" onSubmit={register}>
                <label>Email<input type="email" required maxLength={254} value={identifier} onChange={e => setIdentifier(e.target.value)} autoComplete="email" /></label>
                <label>Как к вам обращаться<input required minLength={2} maxLength={100} value={displayName} onChange={e => setDisplayName(e.target.value)} autoComplete="name" /></label>
                <label>Телефон <span>(необязательно)</span><input type="tel" maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} autoComplete="tel" /></label>
                <label>Пароль<input type="password" required minLength={12} maxLength={200} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" /><span>Не менее 12 символов</span></label>
                {error && <p className="commerce-error" role="alert">{error}</p>}
                <button className="commerce-primary" disabled={busy}>{busy ? "Создаём…" : "Создать аккаунт"}</button>
                <button type="button" className="commerce-quiet-button" onClick={resetAuth}>Вернуться ко входу</button>
                <p className="commerce-legal-note">Регистрируясь, вы соглашаетесь с условиями обработки персональных данных магазина. Перед публикацией магазина здесь должны быть размещены утверждённые юридические документы.</p>
              </form>
            )}

            {step === "staff-pin" && (
              <form className="commerce-form" onSubmit={event => { event.preventDefault(); setError(""); setStep("staff-totp"); }}>
                <label>Логин сотрудника<input value={identifier} readOnly /></label>
                <label>PIN-код<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
                {error && <p className="commerce-error" role="alert">{error}</p>}
                <button className="commerce-primary">Продолжить</button>
                <button type="button" className="commerce-quiet-button" onClick={() => { setPin(""); setError(""); setStep("staff-totp"); }}>Пропустить PIN, если он отключён</button>
                <button type="button" className="commerce-quiet-button" onClick={resetAuth}>Назад</button>
              </form>
            )}

            {step === "staff-totp" && (
              <form className="commerce-form" onSubmit={staffLogin}>
                <label>Код Яндекс Ключа<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={totp} onChange={e => setTotp(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
                {error && <p className="commerce-error" role="alert">{error}</p>}
                <button className="commerce-primary" disabled={busy}>{busy ? "Проверяем…" : "Войти в панель управления"}</button>
                <button type="button" className="commerce-quiet-button" onClick={() => { setTotp(""); void staffLogin(); }}>Пропустить второй фактор, если он отключён</button>
                <button type="button" className="commerce-quiet-button" onClick={() => { setError(""); setTotp(""); setStep("staff-pin"); }}>Назад к PIN</button>
              </form>
            )}
            </div>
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
          <div className="commerce-actions"><a className="commerce-quiet-button" href="/api/account/social/telegram/start">Подключить Telegram</a><a className="commerce-quiet-button" href="/api/account/social/vk/start">Подключить VK ID</a>{process.env.NEXT_PUBLIC_MAX_BOT_DEEPLINK && <button className="commerce-quiet-button" type="button" disabled={linkingMax} onClick={startMaxLink}>{linkingMax ? "Создаём ссылку…" : "Подключить MAX"}</button>}<button className="commerce-quiet-button" onClick={logout}>Выйти</button></div>
        </div>
        <section className="commerce-panel">
          {socialMessage && <p className="commerce-muted" role="status">{socialMessage}</p>}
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
