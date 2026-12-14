import {useState} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {Err,Ok,Badge,date} from '../ui';
import {DISTRICTS} from '../districts';
export default function Profile({user,onUser}){
  const {t}=useT();const [f,setF]=useState({name:user.name,phone:user.phone||'',district:user.district||'',sms_optin:!!user.sms_optin}),[p,setP]=useState({current:'',next:''}),[ok,setOk]=useState(''),[err,setErr]=useState(''),[ok2,setOk2]=useState(''),[err2,setErr2]=useState('');
  return <div className="wrap narrow pad">
    <form className="card form" onSubmit={async e=>{e.preventDefault();setErr('');setOk('');try{const r=await api('/auth/me',{method:'PATCH',body:f});onUser(r.user);setOk(t('saved'))}catch(x){setErr(x.message)}}}>
      <h2>{t('prof_t')}</h2><p className="muted">{user.email} · {t('plan')}: <Badge kind={user.plan==='pro'?'ok':'info'}>{user.plan==='pro'?t('plan_pro'):t('plan_free')}</Badge>{user.plan==='pro'&&user.plan_until&&` · ${t('until')} ${date(user.plan_until)}`}</p>
      <label>{t('name')}<input value={f.name} onChange={e=>setF({...f,name:e.target.value})} required/></label>
      <div className="two"><label>{t('phone')}<input value={f.phone} onChange={e=>setF({...f,phone:e.target.value})}/></label><label>{t('district')}<select value={f.district} onChange={e=>setF({...f,district:e.target.value})}><option value=""/>{DISTRICTS.map(d=><option key={d}>{d}</option>)}</select></label></div>
      <label className="chk"><input type="checkbox" checked={f.sms_optin} onChange={e=>setF({...f,sms_optin:e.target.checked})}/> <span>{t('sms_optin')}</span></label>
      <Err e={err}/><Ok m={ok}/><button className="btn">{t('save')}</button></form>
    {user.role==='farmer'&&<Coop user={user} onUser={onUser}/>}
    <form className="card form" onSubmit={async e=>{e.preventDefault();setErr2('');setOk2('');try{await api('/auth/password',{method:'POST',body:p});setOk2(t('saved'));setP({current:'',next:''})}catch(x){setErr2(x.message)}}}>
      <h3>{t('change_pw')}</h3>
      <label>{t('cur_pw')}<input type="password" value={p.current} onChange={e=>setP({...p,current:e.target.value})} required autoComplete="current-password"/></label>
      <label>{t('new_pw')}<input type="password" value={p.next} onChange={e=>setP({...p,next:e.target.value})} required minLength="8" autoComplete="new-password"/></label>
      <Err e={err2}/><Ok m={ok2}/><button className="btn">{t('save')}</button></form></div>;
}

function Coop({user,onUser}){
  const {t}=useT();const [code,setCode]=useState(''),[err,setErr]=useState(''),[ok,setOk]=useState('');
  const refresh=()=>api('/auth/me').then(r=>onUser(r.user));
  return <div className="card form"><h3>🌾 {t('coop_t')}</h3>
    {user.coop?<><p>{t('coop_in')} <b>{user.coop.name}</b>.</p><p className="muted">{t('c_privacy_me')}</p>
      <button className="btn ghost danger" onClick={async()=>{if(confirm(t('coop_leave_q'))){try{await api('/auth/leave-coop',{method:'POST'});refresh()}catch(x){setErr(x.message)}}}}>{t('coop_leave')}</button></>
    :<form onSubmit={async e=>{e.preventDefault();setErr('');setOk('');try{await api('/auth/join-coop',{method:'POST',body:{code}});setOk(t('saved'));setCode('');refresh()}catch(x){setErr(x.message)}}}>
      <p className="muted">{t('coop_help')}</p><label>{t('c_code')}<input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} maxLength="9" placeholder="ABCD2345" required/></label>
      <p className="disc">{t('c_privacy_me')}</p><button className="btn">{t('coop_join')}</button></form>}
    <Err e={err}/><Ok m={ok}/></div>;
}
