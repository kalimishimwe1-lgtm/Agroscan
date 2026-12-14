import {useState,useEffect} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {Err,Ok,Spinner,Badge,date} from '../ui';
export default function Upgrade({user,onUser}){
  const {t}=useT();const [plan,setPlan]=useState(null),[phone,setPhone]=useState(user.phone||''),[pay,setPay]=useState(null),[err,setErr]=useState(''),[hist,setHist]=useState([]);
  useEffect(()=>{api('/payments/plan').then(setPlan).catch(e=>setErr(e.message));api('/payments').then(r=>setHist(r.rows)).catch(()=>{})},[]);
  useEffect(()=>{
    if(!pay||pay.status!=='pending'||pay.provider!=='mtn_momo')return;
    const i=setInterval(async()=>{try{const r=await api('/payments/'+pay.id);if(r.status!=='pending'){setPay(p=>({...p,status:r.status}));if(r.status==='paid')api('/auth/me').then(x=>onUser(x.user))}}catch(e){}},4000);
    return()=>clearInterval(i)},[pay]);
  const start=async e=>{e.preventDefault();setErr('');try{setPay(await api('/payments/checkout',{method:'POST',body:{phone}}))}catch(x){setErr(x.message)}};
  if(!plan)return <div className="wrap pad"><Err e={err}/><Spinner/></div>;
  const rows=[['scans_free','scans_pro'],['review_free','review_pro']];
  return <div className="wrap narrow pad"><h1>{t('upgrade_t')}</h1>
    {user.plan==='pro'&&<div className="note soft">✔ {t('you_are_pro')} {user.plan_until&&`(${t('until')} ${date(user.plan_until)})`}</div>}
    <div className="two plans">
      <div className="card"><h3>{t('plan_free')}</h3><p className="price">0 RWF</p><ul><li>{plan.free_scans} {t('scans_month')}</li><li>{t('library_free')}</li><li>{t('expert_on_ask')}</li></ul></div>
      <div className="card pro"><h3>AgroScan Pro</h3><p className="price">{plan.price.toLocaleString()} RWF <small>/ {plan.days} {t('days')}</small></p><ul><li>✔ {t('unlimited')}</li><li>✔ {t('library_free')}</li><li>✔ {t('expert_on_ask')}</li></ul></div></div>
    {!pay||pay.status==='failed'?<form className="card form" onSubmit={start}>
      {pay?.status==='failed'&&<Err e={t('pay_failed')}/>}
      {plan.provider==='mtn_momo'?<><label>{t('momo_number')}<input value={phone} onChange={e=>setPhone(e.target.value)} inputMode="tel" required placeholder="0788 123 456"/></label><p className="muted">{t('momo_help')}</p></>
        :<p className="muted">{t('manual_help')}</p>}
      <Err e={err}/><button className="btn lg">{plan.provider==='mtn_momo'?t('pay_now'):t('request_pro')} · {plan.price.toLocaleString()} RWF</button></form>
    :<div className="card center">
      {pay.status==='paid'?<><h2>🎉 {t('pay_ok')}</h2><a className="btn" href="#/scan">{t('nav_scan')}</a></>
       :pay.provider==='mtn_momo'?<><Spinner/><p>{t('pay_wait')}</p></>
       :<><h3>{t('manual_t')}</h3><p style={{whiteSpace:'pre-wrap'}}>{pay.manual_text||t('manual_none')}</p><p>{t('reference')}: <code>{pay.reference.slice(0,8)}</code></p><p className="muted">{t('manual_after')}</p></>}</div>}
    {hist.length>0&&<><h3>{t('pay_history')}</h3><div className="list">{hist.map(h=><div key={h.id} className="card item"><div className="grow">{h.amount.toLocaleString()} {h.currency} · {date(h.created_at)}</div><Badge kind={h.status==='paid'?'ok':h.status==='failed'?'bad':'warn'}>{h.status}</Badge></div>)}</div></>}
  </div>;
}
