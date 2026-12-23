"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Theme = "cottagecore" | "glass" | "kawaii";
const themes: { id: Theme; label: string }[] = [
  { id: "cottagecore", label: "Романтика" },
  { id: "glass", label: "Стекло" },
  { id: "kawaii", label: "Пастель" },
];

export default function Home() {
  const [theme, setTheme] = useState<Theme>("cottagecore");
  useEffect(() => {
    const saved = window.localStorage.getItem("miola-theme") as Theme | null;
    if (saved && themes.some((item) => item.id === saved)) setTheme(saved);
  }, []);
  function changeTheme(next: Theme) {
    setTheme(next);
    window.localStorage.setItem("miola-theme", next);
  }

  return (
    <main className={`store theme-${theme}`}>
      <div className="announcement">Авторские изделия ручной работы · Создано с вниманием к деталям</div>
      <header className="header shell">
        <Link className="brand" href="/" aria-label="ТМ MiOla — главная"><span className="brand-mark">M</span><span><strong>ТМ MiOla</strong><small>handmade boutique</small></span></Link>
        <nav className="main-nav" aria-label="Основная навигация"><a href="#collection">Коллекция</a><a href="#about">О мастерской</a><a href="#contacts">Контакты</a></nav>
        <div className="header-actions"><a className="login-link" href="/account">Войти</a><a className="bag-link" href="/cart" aria-label="Корзина">Корзина <span>0</span></a></div>
      </header>

      <section className="hero shell">
        <div className="hero-copy">
          <p className="eyebrow">Маленькие вещи. Большие чувства.</p>
          <h1>Вещи, в которых<br /><em>живёт душа.</em></h1>
          <p className="hero-description">Авторские украшения и предметы для дома, созданные вручную. Каждая деталь — со своим характером и историей.</p>
          <div className="hero-actions"><a className="button button-primary" href="#collection">Смотреть коллекцию <span aria-hidden="true">↗</span></a><a className="text-link" href="#about">История мастерской</a></div>
          <div className="hero-note"><span className="note-line" /> Небольшие серии · Ручная работа · С любовью</div>
        </div>
        <div className="hero-gallery" aria-label="Галерея авторских изделий">
          <div className="gallery-card gallery-one"><div className="art art-one"><span className="art-orbit" /><span className="art-stone" /><span className="art-caption">форма и фактура</span></div></div>
          <div className="gallery-card gallery-two"><div className="art art-two"><span className="art-vase" /><span className="art-caption">тихая эстетика</span></div></div>
          <div className="gallery-card gallery-three"><div className="art art-three"><span className="art-flower">✳</span><span className="art-caption">тепло рук</span></div></div>
          <div className="gallery-card gallery-four"><div className="art art-four"><span className="art-pearl" /><span className="art-caption">особенные детали</span></div></div>
          <span className="gallery-stamp">made<br />with care</span>
        </div>
      </section>

      <section className="theme-bar shell" aria-label="Выбор оформления"><span>Настроение бутика</span><div className="theme-options">{themes.map((item) => <button key={item.id} className={theme === item.id ? "theme-choice active" : "theme-choice"} onClick={() => changeTheme(item.id)} aria-pressed={theme === item.id}>{item.label}</button>)}</div></section>

      <section className="collection shell" id="collection">
        <div className="section-heading"><div><p className="eyebrow">Из мастерской</p><h2>Коллекция <em>MiOla</em></h2></div><p>Здесь появятся изделия, доступные<br className="desktop-break" /> для заказа.</p></div>
        <div className="empty-catalog"><span className="empty-icon">✳</span><h3>Коллекция готовится</h3><p>Мы бережно собираем первые изделия. Скоро здесь появятся украшения, предметы декора и другие авторские работы.</p><a href="#contacts" className="text-link">Задать вопрос мастерской ↗</a></div>
      </section>

      <section className="about shell" id="about"><div className="about-mark">M.</div><div><p className="eyebrow">За каждой вещью — человек</p><h2>Не массовое производство.<br /><em>А внимание к каждой детали.</em></h2><p>MiOla — мастерская авторских вещей, где ценят индивидуальность, материалы и ручной труд. Мы верим, что предметы вокруг могут делать повседневность теплее.</p></div></section>

      <footer className="footer shell" id="contacts"><div className="footer-brand"><strong>ТМ MiOla</strong><span>Авторская мастерская</span></div><div className="footer-copy">Связь с мастерской и помощь с заказом</div><a href="mailto:hello@miola.store">Написать нам ↗</a><small>© {new Date().getFullYear()} ТМ MiOla</small></footer>
    </main>
  );
}
