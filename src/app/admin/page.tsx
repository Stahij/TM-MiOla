"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Product = { id: string; name: string; slug: string; priceMinor: number; currency: string; category: string; status: string; stock: number };
type Draft = { name: string; slug: string; description: string; price: string; category: string; status: "DRAFT"|"PUBLISHED"|"HIDDEN"|"ARCHIVED"; stock: string };
const empty: Draft = { name:"",slug:"",description:"",price:"",category:"Украшения и аксессуары",status:"DRAFT",stock:"0" };
const statusLabels: Record<string,string> = { DRAFT:"Черновик",PUBLISHED:"Опубликован",HIDDEN:"Скрыт",ARCHIVED:"Архив" };

export default function AdminPage() {
  const [admin,setAdmin] = useState<{email:string;displayName:string}|null>(null);
  const [products,setProducts] = useState<Product[]>([]);
  const [draft,setDraft] = useState<Draft>(empty);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  async function load() {
    const me = await fetch("/api/admin/me");
    if (!me.ok) { setAdmin(null); setLoading(false); return; }
    const meData = await me.json(); setAdmin(meData.admin);
    const response = await fetch("/api/admin/products");
    if (response.ok) setProducts((await response.json()).products);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:form.get("email"),password:form.get("password")})});
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Не удалось войти."); else await load();
    setBusy(false);
  }
  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const payload = { name:draft.name,slug:draft.slug,description:draft.description,priceMinor:Math.round(Number(draft.price)*100),currency:"RUB",category:draft.category,status:draft.status,stock:Number(draft.stock),materials:"",dimensions:"",weightGrams:null,madeToOrder:false };
    const response = await fetch("/api/admin/products",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Не удалось сохранить товар."); else { setDraft(empty); await load(); }
    setBusy(false);
  }
  async function changeStatus(product: Product, status: Draft["status"]) {
    const response = await fetch(`/api/admin/products/${product.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})});
    if (!response.ok) { const data = await response.json(); setError(data.error ?? "Ошибка обновления."); } else await load();
  }
  async function removeProduct(product: Product) {
    if (!window.confirm(`Удалить «${product.name}»?`)) return;
    const response = await fetch(`/api/admin/products/${product.id}`,{method:"DELETE"});
    if (!response.ok) setError("Не удалось удалить товар."); else await load();
  }
  async function logout() { await fetch("/api/admin/logout",{method:"POST"}); setAdmin(null); setProducts([]); }
  if (loading) return <main className="admin-page"><p>Загрузка панели…</p></main>;
  if (!admin) return <main className="admin-page"><form className="admin-login" onSubmit={login}><Link className="admin-brand" href="/">ТМ MiOla</Link><p className="eyebrow">Управление магазином</p><h1>Вход в админ-панель</h1><label>Email<input name="email" type="email" autoComplete="username" required /></label><label>Пароль<input name="password" type="password" autoComplete="current-password" required /></label>{error && <p className="admin-error">{error}</p>}<button disabled={busy}>{busy?"Входим…":"Войти"}</button><Link href="/">Вернуться в магазин</Link></form></main>;
  return <main className="admin-page"><header className="admin-top"><Link className="admin-brand" href="/">ТМ MiOla</Link><span>{admin.displayName} · {admin.email}</span><button className="admin-logout" onClick={logout}>Выйти</button></header><div className="admin-content"><p className="eyebrow">Панель продавца</p><h1>Каталог</h1><p className="admin-intro">Добавляйте изделия и управляйте их публикацией. В публичном каталоге отображаются только опубликованные товары.</p><section className="admin-panel"><h2>Новое изделие</h2><form className="product-form" onSubmit={createProduct}><label>Название<input value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value,slug:draft.slug || e.target.value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")})} required minLength={2}/></label><label>URL (латиница)<input value={draft.slug} onChange={e=>setDraft({...draft,slug:e.target.value})} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required/></label><label>Категория<select value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}>{["Украшения и аксессуары","Декор и интерьер","Одежда и текстиль","Керамика и глина","Свечи и ароматика","Косметика handmade","Игрушки и подарки","Картины и искусство","Кожаные изделия","Индивидуальные изделия","Разное"].map(x=><option key={x}>{x}</option>)}</select></label><label>Цена, RUB<input type="number" min="0" step="0.01" value={draft.price} onChange={e=>setDraft({...draft,price:e.target.value})} required/></label><label>Остаток<input type="number" min="0" step="1" value={draft.stock} onChange={e=>setDraft({...draft,stock:e.target.value})}/></label><label>Статус<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as Draft["status"]})}>{Object.entries(statusLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label><label className="wide">Описание<textarea rows={4} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label><div className="wide"><button disabled={busy}>{busy?"Сохраняем…":"Сохранить изделие"}</button></div></form>{error && <p className="admin-error">{error}</p>}</section><section className="admin-panel"><div className="admin-list-heading"><h2>Изделия ({products.length})</h2><span>Точные остатки видны только в админке</span></div>{products.length===0?<p className="admin-empty">Каталог пока пуст. Добавьте первое изделие выше.</p>:<div className="admin-products">{products.map(product=><article className="admin-product" key={product.id}><div><strong>{product.name}</strong><small>{product.category} · {(product.priceMinor/100).toLocaleString("ru-RU")} {product.currency} · остаток: {product.stock}</small></div><select aria-label={`Статус ${product.name}`} value={product.status} onChange={e=>void changeStatus(product,e.target.value as Draft["status"])}>{Object.entries(statusLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select><button className="delete-product" onClick={()=>void removeProduct(product)}>Удалить</button></article>)}</div>}</section></div></main>;
}
