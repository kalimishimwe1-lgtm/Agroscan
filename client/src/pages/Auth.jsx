import {useState} from 'react';
import {api,setToken} from '../api';
import {useT} from '../i18n';
import {Err} from '../ui';
import {DISTRICTS} from '../districts';
export default function Auth({mode,onAuth,site={}}){
  const {t}=useT();const reg=mode==='register';
  const [f,setF]=useState({name:'',email:'',password:'',phone:'',district:'',sms_optin:false}),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
  const s=k=>e=>setF({...f,[k]:e.target.value});
  const submit=async e=>{e.preventDefault();setErr('');setBusy(true);
    try{const r=await api(reg?'/auth/register':'/auth/login',{method:'POST',body:reg?f:{email:f.email,password:f.password}});setToken(r.token);onAuth(r.user)}catch(x){setErr(x.message)}setBusy(false)};
  return <div className="wrap narrow pad"><form className="card form" onSubmit={submit}>
    <h2>{reg?t('reg_t'):t('login_t')}</h2>
    {reg&&<label>{t('name')}<input value={f.name} onChange={s('name')} required autoComplete="name"/></label>}
    <label>{t('email')}<input type="email" value={f.email} onChange={s('email')} required autoComplete="email"/></label>
    <label>{t('password')}<input type="password" value={f.password} onChange={s('password')} required minLength={reg?8:1} autoComplete={reg?'new-password':'current-password'}/>{reg&&<small>{t('pw_hint')}</small>}</label>
    {reg&&<div className="two"><label>{t('phone')}<input value={f.phone} onChange={s('phone')} inputMode="tel" autoComplete="tel"/></label><label>{t('district')}<select value={f.district} onChange={s('district')}><option value=""/>{DISTRICTS.map(d=><option key={d}>{d}</option>)}</select></label></div>}
    {reg&&<label className="chk"><input type="checkbox" checked={f.sms_optin} onChange={e=>setF({...f,sms_optin:e.target.checked})}/> <span>{t('sms_optin')}</span></label>}
    <Err e={err}/>
    <button className="btn lg" disabled={busy}>{busy?'…':reg?t('register'):t('login')}</button>
    <p className="alt">{reg?t('have_acc'):t('no_acc')} <a href={reg?'#/login':'#/register'}>{reg?t('login'):t('register')}</a></p>
  </form></div>;
}
