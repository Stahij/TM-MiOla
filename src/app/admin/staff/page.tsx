"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Permission = "DASHBOARD_READ" | "PRODUCTS_READ" | "PRODUCTS_WRITE" | "ORDERS_READ" | "ORDERS_WRITE";
type Status = "ACTIVE" | "BLOCKED" | "DISABLED";
type Staff = {
  id:string; login:string; displayName:string; status:Status; createdAt:string;
  requireLoginOverride:boolean|null; requirePinOverride:boolean|null; requireTotpOverride:boolean|null;
  totp:{enabledAt:string|null}|null;
  permissions:{permission:Permission;grantedAt:string}[];
};
type Draft = {
  displayName:string; status:Status; permissions:Permission[];
  requireLoginOverride:boolean|null; requirePinOverride:boolean|null; requireTotpOverride:boolean|null;
};
type Policy = {requireLogin:boolean;requirePin:boolean;requireTotp:boolean};
const labels:Record<Permission,string> = {
  DASHBOARD_READ:"Просмотр панели", PRODUCTS_READ:"Просмотр каталога",
  PRODUCTS_WRITE:"Изменение каталога", ORDERS_READ:"Просмотр заказов",
  ORDERS_WRITE:"Изменение заказов",
};
const dateTime=(value:string)=>new Date(value).toLocaleString("ru-RU",{dateStyle:"medium",timeStyle:"short"});
const emptyPolicy:Policy={requireLogin:true,requirePin:true,requireTotp:true};

export default function StaffManagementPage() {
  const [authorized,setAuthorized]=useState<boolean|null>(null);
  const [staff,setStaff]=useState<Staff[]>([]);
  const [drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [policy,setPolicy]=useState<Policy>(emptyPolicy);
  const [name,setName]=useState("");
  const [created,setCreated]=useState<{login:string;pin:string;secret:string;uri:string}|null>(null);
  const [totpTarget,setTotpTarget]=useState<string|null>(null);
  const [pinReset,setPinReset]=useState<{staffId:string;pin:string}|null>(null);
  const [totp,setTotp]=useState<{secret:string;uri:string}|null>(null);
  const [code,setCode]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);

  async function load() {
    setError("");
    const me=await fetch("/api/admin/me",{cache:"no-store"});
    const meData=await me.json().catch(()=>({}));
    if(!me.ok || !meData.admin?.isSuperAdmin){setAuthorized(false);return;}
    setAuthorized(true);
    const response=await fetch("/api/admin/staff",{cache:"no-store"});
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.error??"Не удалось загрузить список сотрудников.");
    const records:Staff[]=data.staff??[];
    setStaff(records);
    setPolicy(data.policy??emptyPolicy);
    setDrafts(Object.fromEntries(records.map(item=>[item.id,{
      displayName:item.displayName,status:item.status,
      permissions:item.permissions.map(grant=>grant.permission),
      requireLoginOverride:item.requireLoginOverride,
      requirePinOverride:item.requirePinOverride,
      requireTotpOverride:item.requireTotpOverride,
    }])));
  }

  useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"Ошибка загрузки."));},[]);

  async function createStaff(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");setNotice("");setCreated(null);
    try {
      const response=await fetch("/api/admin/staff",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({displayName:name,permissions:[]})});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error??"Не удалось создать сотрудника.");
      setCreated({login:data.credentials.login,pin:data.credentials.initialPin,secret:data.totpSetup.secret,uri:data.totpSetup.otpauthUri});
      setName("");setNotice("Сотрудник создан. Сохраните первичные данные до закрытия страницы.");
      await load();
    } catch(e){setError(e instanceof Error?e.message:"Ошибка создания.");}
    finally{setBusy(false);}
  }

  async function saveStaff(id:string) {
    const draft=drafts[id];if(!draft)return;
    setBusy(true);setError("");setNotice("");
    try {
      const response=await fetch("/api/admin/staff/"+id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error??"Не удалось сохранить настройки.");
      setNotice("Настройки сотрудника сохранены.");await load();
    } catch(e){setError(e instanceof Error?e.message:"Ошибка сохранения.");}
    finally{setBusy(false);}
  }

  async function savePolicy(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");setNotice("");
    try {
      const response=await fetch("/api/admin/staff/policy",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(policy)});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error??"Недопустимая политика.");
      setPolicy(data.policy);setNotice("Глобальная политика обновлена.");
    } catch(e){setError(e instanceof Error?e.message:"Ошибка сохранения политики.");}
    finally{setBusy(false);}
  }

  async function resetPin(id:string) {
    setError("");setNotice("");setPinReset(null);setBusy(true);
    try {
      const response=await fetch("/api/admin/staff/"+id+"/pin",{method:"POST"});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error??"Не удалось сбросить PIN.");
      setPinReset({staffId:id,pin:data.temporaryPin});
      setNotice(data.message);
    } catch(e){setError(e instanceof Error?e.message:"Ошибка сброса PIN.");}
    finally{setBusy(false);}
  }

  async function resetTotp(id:string) {
    setError("");setTotp(null);setCode("");setTotpTarget(id);
    try {
      const response=await fetch("/api/admin/staff/"+id+"/totp",{method:"POST"});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error??"Не удалось выпустить секрет.");
      setTotp({secret:data.secret,uri:data.otpauthUri});
    } catch(e){setError(e instanceof Error?e.message:"Ошибка настройки TOTP.");setTotpTarget(null);}
  }

  async function confirmTotp(id:string) {
    setError("");setNotice("");
    try {
      const response=await fetch("/api/admin/staff/"+id+"/totp",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({code})});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error??"Код не прошёл проверку.");
      setTotpTarget(null);setTotp(null);setCode("");setNotice("Яндекс Ключ подтверждён.");await load();
    } catch(e){setError(e instanceof Error?e.message:"Ошибка подтверждения.");}
  }

  if(authorized===null) return <main className="admin-page"><p className="admin-loading">Проверка доступа…</p></main>;
  if(!authorized) return <main className="admin-page"><section className="admin-login"><h1>Доступ запрещён</h1><p className="admin-muted">Управление сотрудниками доступно только владельцу магазина.</p><Link href="/admin">Вернуться в админ-панель</Link></section></main>;

  return <main className="admin-page">
    <header className="admin-top"><Link className="admin-brand" href="/">ТМ MiOla</Link><span className="admin-user">Управление персоналом</span><Link className="admin-logout" href="/admin">В админ-панель</Link></header>
    <div className="staff-management">
      <div className="admin-page-heading"><div><p className="eyebrow">Панель владельца</p><h1>Сотрудники</h1></div></div>
      {error&&<p className="admin-error admin-notice" role="alert">{error}</p>}
      {notice&&<p className="admin-success admin-notice" role="status">{notice}</p>}

      <section className="admin-panel">
        <h2>Создать сотрудника</h2>
        <p className="admin-muted">Логин и PIN генерируются автоматически. Секрет Яндекс Ключ и первичный PIN будут показаны только один раз.</p>
        <form className="staff-create-form" onSubmit={createStaff}>
          <label>Имя сотрудника<input value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={80} required /></label>
          <button disabled={busy}>{busy?"Создание…":"Создать учётную запись"}</button>
        </form>
        {created&&<div className="staff-credentials" role="status">
          <h3>Первичные данные — сохраните сейчас</h3>
          <p>Логин: <code>{created.login}</code></p><p>PIN: <code>{created.pin}</code></p>
          <p>Секрет Яндекс Ключ: <code>{created.secret}</code></p><p>URI: <code>{created.uri}</code></p>
          <p>Добавьте ключ в приложение Яндекс Ключ, затем подтвердите код в карточке сотрудника. До подтверждения TOTP вход невозможен.</p>
        </div>}
      </section>

      <section className="admin-panel">
        <h2>Политика для новых сотрудников</h2>
        <p className="admin-muted">Логин обязателен. Нельзя отключить одновременно PIN и Яндекс Ключ.</p>
        <form className="staff-policy-form" onSubmit={savePolicy}>
          <label className="admin-checkbox-label"><input type="checkbox" checked disabled /> Четырёхзначный логин</label>
          <label className="admin-checkbox-label"><input type="checkbox" checked={policy.requirePin} onChange={e=>setPolicy({...policy,requirePin:e.target.checked})} /> Шестизначный PIN</label>
          <label className="admin-checkbox-label"><input type="checkbox" checked={policy.requireTotp} onChange={e=>setPolicy({...policy,requireTotp:e.target.checked})} /> Яндекс Ключ (TOTP)</label>
          <button disabled={busy||(!policy.requirePin&&!policy.requireTotp)}>Сохранить политику</button>
        </form>
      </section>

      <section className="admin-panel">
        <div className="admin-list-heading"><h2>Учётные записи ({staff.length})</h2><span>Права, статус и индивидуальная политика</span></div>
        {staff.length===0?<p className="admin-empty">Сотрудники ещё не созданы.</p>:<div className="staff-list">
          {staff.map(item=>{
            const draft=drafts[item.id];if(!draft)return null;
            const update=(patch:Partial<Draft>)=>setDrafts(current=>({...current,[item.id]:{...draft,...patch}}));
            return <article className="staff-card" key={item.id}>
              <div className="staff-card-heading"><div><strong>{item.displayName}</strong><small>Логин {item.login} · {dateTime(item.createdAt)}</small></div><span className={"admin-order-status "+(item.status==="ACTIVE"?"status-delivered":"status-cancelled")}>{item.status==="ACTIVE"?"Активен":item.status==="BLOCKED"?"Заблокирован":"Отключён"}</span></div>
              <div className="staff-edit-grid">
                <label>Имя<input value={draft.displayName} onChange={e=>update({displayName:e.target.value})} minLength={2} maxLength={80}/></label>
                <label>Статус<select value={draft.status} onChange={e=>update({status:e.target.value as Status})}><option value="ACTIVE">Активен</option><option value="BLOCKED">Заблокирован</option><option value="DISABLED">Отключён</option></select></label>
              </div>
              <h3>Разрешения</h3>
              <div className="staff-permissions">{(Object.keys(labels) as Permission[]).map(permission=><label className="admin-checkbox-label" key={permission}><input type="checkbox" checked={draft.permissions.includes(permission)} onChange={e=>update({permissions:e.target.checked?[...draft.permissions,permission]:draft.permissions.filter(p=>p!==permission)})}/>{labels[permission]}</label>)}</div>
              <h3>Индивидуальная политика</h3>
              <div className="staff-edit-grid">
                {([{key:"requireLoginOverride",label:"Логин"},{key:"requirePinOverride",label:"PIN"},{key:"requireTotpOverride",label:"Яндекс Ключ"}] as const).map(({key,label})=><label key={key}>{label}<select value={draft[key]===null?"DEFAULT":draft[key]?"ON":"OFF"} onChange={e=>update({[key]:e.target.value==="DEFAULT"?null:e.target.value==="ON"} as Partial<Draft>)}><option value="DEFAULT">По умолчанию</option><option value="ON">Обязательно</option><option value="OFF">Не требовать</option></select></label>)}
              </div>
              <p className="admin-hint">Сервер не позволит отключить идентификатор логина или оставить сотрудника без PIN и TOTP. Для суперадминистратора действуют обязательные PIN + TOTP.</p>
              <div className="staff-card-actions">
                <span className="admin-hint">Яндекс Ключ: {item.totp?.enabledAt?"подтверждён":"не привязан"}</span>
                <button type="button" className="admin-logout" disabled={busy} onClick={()=>void resetPin(item.id)}>Сбросить PIN</button>
                <button type="button" className="admin-logout" disabled={busy} onClick={()=>void resetTotp(item.id)}>Сбросить / настроить ключ</button>
                <button type="button" disabled={busy} onClick={()=>void saveStaff(item.id)}>Сохранить сотрудника</button>
              </div>
              {pinReset?.staffId===item.id&&<div className="staff-credentials"><h3>Новый временный PIN — показывается один раз</h3><p>PIN: <code>{pinReset.pin}</code></p><p>Передайте его сотруднику по защищённому каналу. После входа сотруднику потребуется сменить PIN.</p></div>}
              {totpTarget===item.id&&totp&&<div className="staff-credentials">
                <h3>Новый секрет Яндекс Ключ</h3><p>Секрет: <code>{totp.secret}</code></p><p>URI: <code>{totp.uri}</code></p>
                <label>Шестизначный код<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))}/></label>
                <button type="button" disabled={code.length!==6} onClick={()=>void confirmTotp(item.id)}>Подтвердить привязку</button>
              </div>}
            </article>;
          })}
        </div>}
      </section>
    </div>
  </main>;
}
