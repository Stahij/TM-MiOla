"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    WebApp?: {
      initData?: string;
      ready?: () => void;
    };
  }
}

type AuthResult = { status?: "linked" | "signed-in"; error?: string; code?: string };

export default function MaxMiniAppPage() {
  const [message, setMessage] = useState("Подключаем MAX Bridge…");
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);

  useEffect(() => {
    let active = true;
    const authenticate = async () => {
      const initData = window.WebApp?.initData;
      if (!initData) {
        if (active) setMessage("Не удалось получить подписанные данные MAX. Откройте эту страницу из мини-приложения MAX.");
        return;
      }
      if (submitted.current) return;
      submitted.current = true;
      window.WebApp?.ready?.();
      setBusy(true);
      setMessage("Проверяем защищённые данные MAX…");
      try {
        const response = await fetch("/api/account/social/max", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ initData }),
          cache: "no-store",
        });
        const result = await response.json() as AuthResult;
        if (!response.ok) {
          submitted.current = false;
          setMessage(result.error || "Не удалось выполнить вход через MAX.");
          return;
        }
        if (result.status === "linked") {
          setMessage("MAX успешно привязан к вашему аккаунту. Теперь можно входить через MAX.");
          return;
        }
        if (result.status === "signed-in") {
          setMessage("Вход выполнен. Открываем личный кабинет…");
          window.location.replace("/account");
          return;
        }
        setMessage("Неизвестный ответ сервера.");
      } catch {
        submitted.current = false;
        setMessage("Ошибка соединения. Перезапустите мини-приложение MAX.");
      } finally {
        if (active) setBusy(false);
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>('script[data-max-bridge="true"]');
    if (window.WebApp?.initData) {
      void authenticate();
    } else if (existingScript) {
      existingScript.addEventListener("load", authenticate, { once: true });
      const timeout = window.setTimeout(() => {
        if (!window.WebApp?.initData && active) setMessage("MAX Bridge не загрузился. Откройте мини-приложение повторно.");
      }, 8000);
      return () => {
        active = false;
        window.clearTimeout(timeout);
        existingScript.removeEventListener("load", authenticate);
      };
    } else {
      const script = document.createElement("script");
      script.src = "https://st.max.ru/js/max-web-app.js";
      script.async = true;
      script.dataset.maxBridge = "true";
      script.onload = () => { void authenticate(); };
      script.onerror = () => { if (active) setMessage("Не удалось загрузить MAX Bridge."); };
      document.head.appendChild(script);
      return () => { active = false; };
    }
    return () => { active = false; };
  }, []);

  return (
    <main className="commerce-page">
      <div className="commerce-shell">
        <Link className="commerce-back" href="/account">← Личный кабинет</Link>
        <section className="commerce-panel commerce-auth">
          <p className="eyebrow">ТМ MiOla · MAX Mini App</p>
          <h1>Вход через MAX</h1>
          <p className="commerce-muted" role="status">{message}</p>
          {busy && <p className="commerce-muted">Пожалуйста, не закрывайте мини-приложение.</p>}
          <Link className="commerce-quiet-button" href="/account">Перейти к обычному входу</Link>
        </section>
      </div>
    </main>
  );
}
