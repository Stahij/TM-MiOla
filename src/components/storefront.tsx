"use client";
import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
import {usePathname} from "next/navigation";
import {useTheme,ThemeId} from "@/context/ThemeContext";
type Product={id:string;name:string;slug:string;description:string;priceMinor:number;currency:string;category:string;status:string;stock:number;madeToOrder:boolean;materials:string;images:{id:string;url:string;alt:string;position:number}[];createdAt:string};
const themeNames:{id:ThemeId;label:string;colors:string[]}[]=[{id:"cottagecore",label:"Romantic Cottagecore",colors:["#f3e3d3","#b35c4e","#8d9b6e"]},{id:"glassmorphism",label:"Frosted Glassmorphism",colors:["#f7c6db","#c5b4f3","#b8d4fa"]},{id:"kawaii",label:"Soft Kawaii / Craft Pastel",colors:["#f59bb5","#fcf0e8","#b8d4fa"]}];
function BrandArt({footer=false}:{footer?:boolean}){const {theme}=useTheme();const src=theme==="cottagecore"?(footer?"/decor/1798018470950.png":"/decor/1798018483591.png"):theme==="glassmorphism"?(footer?"/decor/1798018490153.png":"/decor/1798018474371.png"):(footer?"/decor/1798018464120.png":"/decor/1798018485504.png");return <img className={footer?"miola-footer-art":"miola-brand-art"} src={src} alt="" aria-hidden="true"/>}
export function ThemeSwitcher(){const {theme,setTheme}=useTheme();return <div className="miola-theme-bar"><div className="miola-container miola-theme-bar__inner"><details className="miola-theme-palette"><summary aria-label="Выбрать оформление мастерской" title="Палитра оформления">🎨</summary><div className="miola-theme-pills">{themeNames.map(t=><button key={t.id} onClick={()=>setTheme(t.id)} className={theme===t.id?"theme-pill active":"theme-pill"} aria-pressed={theme===t.id}><i>{t.colors.map(c=><b key={c} style={{background:c}}/>)}</i><span>{t.label}</span></button>)}</div></details></div></div>}
export function Header(){const path=usePathname();const [open,setOpen]=useState(false);const links=[["Главная","/"],["Каталог","/catalog"],["О мастерской","/#about"],["Индивидуальный заказ","/#custom-order"],["Контакты","/#contacts"]];return <header className="miola-header"><div className="miola-container miola-header__inner"><button className="miola-burger" onClick={()=>setOpen(!open)} aria-label="Открыть меню">{open?"×":"☰"}</button><Link href="/" className="miola-logo" aria-label="MiOla — главная"><BrandArt/></Link><nav className="miola-nav">{links.map(([label,href])=><Link key={href} href={href} className={path===href?"selected":""}>{label}</Link>)}</nav><div className="miola-header__actions"><Link href="/catalog" aria-label="Каталог">⌕</Link><Link href="/account" aria-label="Профиль">♙</Link><Link href="/cart" aria-label="Корзина">♡</Link></div></div>{open&&<nav className="miola-mobile-menu">{links.map(([label,href])=><Link key={href} href={href} onClick={()=>setOpen(false)}>{label}</Link>)}</nav>}</header>}
function Decorations(){const {theme}=useTheme();return <div className={"miola-decorations decor-"+theme} aria-hidden="true">{theme==="cottagecore"&&<><img className="hero-illustration cottage-branch" src="/decor/1798008705429.png" alt=""/><img className="hero-illustration cottage-spool" src="/decor/1798018481335.png" alt=""/><img className="hero-illustration cottage-lace" src="/decor/1798018478772.png" alt=""/><img className="hero-illustration cottage-lace-medallion" src="/decor/1798018476980.png" alt=""/></>}{theme==="glassmorphism"&&<><img className="hero-illustration glass-vase" src="/decor/1798018474371.png" alt=""/><img className="hero-illustration glass-dreamcatcher" src="/decor/1798018490153.png" alt=""/></>}{theme==="kawaii"&&<><img className="hero-illustration kawaii-bunny" src="/decor/1798018468638.png" alt=""/><img className="hero-illustration kawaii-cat" src="/decor/1798018464120.png" alt=""/><img className="hero-illustration kawaii-flower" src="/decor/1798018485504.png" alt=""/></>}</div>}
export function Hero(){return <section className="miola-hero"><Decorations/><div className="miola-container miola-hero__grid"><div className="miola-hero__content"><p className="eyebrow">Авторская мастерская</p><div className="miola-title-frame"><h1>Творческая<br/>мастерская</h1><div className="miola-script">MiOla</div></div><p className="miola-hero__subtitle">Авторские изделия ручной работы из качественных материалов с любовью к деталям.</p><div className="miola-hero__cta"><Link className="miola-btn-primary" href="/catalog">♧ Перейти в каталог →</Link><Link className="miola-btn-secondary" href="/account">♙ Регистрация</Link></div></div><div className="miola-showcase" aria-label="Витрина мастерской"><div className="showcase-placeholder">Авторские украшения</div><div className="showcase-placeholder">Детали с любовью</div><div className="showcase-placeholder">Ручная работа</div><div className="showcase-placeholder">Особенные подарки</div></div></div></section>}
const filters=["Все","Ободки","Броши","Заколки и гребни","В наличии","Под заказ"];
export function CatalogSection({products,showHeading=true}:{products:Product[];showHeading?:boolean}){const [filter,setFilter]=useState("Все");const [sort,setSort]=useState("popular");const filtered=useMemo(()=>products.filter(p=>filter==="Все"||(filter==="В наличии"?p.stock>0:filter==="Под заказ"?p.madeToOrder:p.category===filter)).sort((a,b)=>sort==="price_asc"?a.priceMinor-b.priceMinor:sort==="price_desc"?b.priceMinor-a.priceMinor:new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()),[products,filter,sort]);return <section className="miola-catalog" id="collection"><div className="miola-container"><div className="miola-catalog__heading">{showHeading&&<><p className="eyebrow">Из мастерской</p><h2>Каталог изделий</h2></>}</div><div className="miola-catalog__toolbar"><div className="miola-filters">{filters.map(f=><button key={f} className={filter===f?"filter-pill active":"filter-pill"} onClick={()=>setFilter(f)}>{f}</button>)}</div><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Сортировка"><option value="popular">По популярности</option><option value="price_asc">Сначала дешевле</option><option value="price_desc">Сначала дороже</option><option value="newest">Новинки</option></select></div>{products.length===0?<div className="miola-empty-state"><span>✿</span><h3>Коллекция готовится</h3><p>Мы бережно собираем первые изделия. Скоро здесь появятся украшения, предметы декора и авторские работы.</p><Link href="/#contacts">Задать вопрос мастерской →</Link></div>:filtered.length===0?<p className="miola-empty-state">По выбранному фильтру изделий пока нет.</p>:<div className="miola-product-grid">{filtered.map(p=><ProductCard key={p.id} product={p}/>)}</div>}</div></section>}
function ProductCard({product:p}:{product:Product}) {
  const available = p.stock > 0;
  const image = p.images?.[0];
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");

  async function addToCart() {
    setAdding(true);
    setMessage("");
    try {
      const response = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: p.id, quantity: 1 }),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error || "Не удалось добавить изделие.");
      } else {
        setMessage("Добавлено в корзину");
      }
    } catch {
      setMessage("Сервер временно недоступен.");
    } finally {
      setAdding(false);
    }
  }

  return <article className="miola-product-card">
    <div className="miola-product-card__media">
      {image ? <img src={image.url} alt={image.alt || p.name} loading="lazy"/> : <div className="product-no-image">Фото изделия</div>}
      <span className={available ? "product-badge in-stock" : "product-badge order"}>{available ? "В наличии" : p.madeToOrder ? "Под заказ" : "Нет в наличии"}</span>
    </div>
    <div className="miola-product-card__body">
      <small>{p.category}</small><h3>{p.name}</h3><p>{p.materials || p.description}</p>
      <strong>{(p.priceMinor/100).toLocaleString("ru-RU")} {p.currency==="RUB"?"₽":p.currency}</strong>
      <button disabled={adding || (!available && !p.madeToOrder)} onClick={() => void addToCart()}>
        {adding ? "Добавляем…" : available ? "В корзину" : p.madeToOrder ? "Заказать" : "Нет в наличии"}
      </button>
      {message && <span className="product-cart-feedback" role="status">{message}</span>}
      <Link className="product-cart-link" href="/cart">Открыть корзину →</Link>
    </div>
  </article>;
}
export function Storefront({catalogOnly=false}:{catalogOnly?:boolean}){const [products,setProducts]=useState<Product[]>([]);const [loading,setLoading]=useState(true);useEffect(()=>{let active=true;fetch("/api/catalog",{cache:"no-store"}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{if(active)setProducts(Array.isArray(d.products)?d.products:[])}).catch(()=>{if(active)setProducts([])}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);return <><Header/><ThemeSwitcher/><main>{!catalogOnly&&<Hero/>}{loading?<div className="miola-container catalog-loading">Загружаем изделия…</div>:<CatalogSection products={products} showHeading={catalogOnly}/ >}{!catalogOnly&&<footer className="miola-footer miola-container" id="contacts"><div className="miola-footer__brand" aria-label="Иллюстрация мастерской"><BrandArt footer/></div><span>Связь с мастерской и помощь с заказом</span><a href="mailto:hello@miola.store">Написать нам</a></footer>}</main></>}
