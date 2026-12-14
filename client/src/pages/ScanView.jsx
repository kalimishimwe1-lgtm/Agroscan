import {useState,useEffect} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {Err,Ok,go,AuthImg,Badge,Confidence,Spinner,date} from '../ui';
export function Detail({s,t}){
  const d=s.disease;
  return <>
    {d&&<p className="muted"><i>{d.scientific}</i> · {t('risk')}: <Badge kind={d.risk==='high'?'bad':d.risk==='medium'?'warn':'ok'}>{d.risk}</Badge></p>}
    {d&&<p>{d.description}</p>}
    {d&&[['symptoms','symptoms'],['treatment','treatment'],['prevention','prevention']].map(([k,l])=>d[k].length>0&&<div key={k} className="sec"><h4>{t(l)}</h4><ul>{d[k].map((x,i)=><li key={i}>{x}</li>)}</ul></div>)}</>;
}
export default function ScanView({id,user}){
  const {t}=useT();const [s,setS]=useState(null),[err,setErr]=useState(''),[msg,setMsg]=useState('');
  const load=()=>api('/scans/'+id).then(r=>setS(r.scan)).catch(e=>setErr(e.message));
  useEffect(()=>{load()},[id]);
  useEffect(()=>{if(s?.status!=='analyzing')return;const i=setInterval(load,2500);return()=>clearInterval(i)},[s?.status]);
  if(err)return <div className="wrap pad"><Err e={err}/><a href="#/history">{t('back')}</a></div>;
  if(!s)return <div className="wrap pad"><Spinner/></div>;
  const ask=async()=>{try{await api(`/scans/${id}/request-review`,{method:'POST'});setMsg(t('asked'));load()}catch(e){setErr(e.message)}};
  const del=async()=>{if(!confirm(t('delete_confirm')))return;try{await api('/scans/'+id,{method:'DELETE'});go('/history')}catch(e){setErr(e.message)}};
  const kind=s.label==='Healthy'?'healthy':s.label==='Not a crop plant'?'noplant':'disease';
  return <div className="wrap narrow pad">
    <a href={user.role==='farmer'?'#/history':user.role==='manager'?'#/coop':'#/expert'}>‹ {t('back')}</a>
    <div className="card result">
      <AuthImg id={s.id}/>
      <p className="muted">{s.crop_emoji} {s.crop} · {date(s.created_at)}{s.notes&&` · “${s.notes}”`}</p>
      {s.status==='analyzing'&&<div className="center"><Spinner/><p>{t('analyzing')}</p></div>}
      {s.status==='queued'&&<div className="note"><h3>⏳ {t('queued_t')}</h3><p>{t('queued_d')}</p></div>}
      {s.status==='completed'&&<>
        <h2>{kind==='healthy'?'✅ '+t('healthy'):kind==='noplant'?'📷 '+t('not_plant'):s.label}</h2>
        {kind==='healthy'&&<p>{t('healthy_d')}</p>}{kind==='noplant'&&<p>{t('not_plant_d')}</p>}
        <p className="meta">{s.source==='expert'?<Badge kind="ok">✔ {t('by_expert')}</Badge>:<Badge kind="info">{t('by_ai')}</Badge>}
          {s.severity&&<> {t('severity')}: <Badge kind={s.severity==='severe'?'bad':s.severity==='moderate'?'warn':'ok'}>{t('sev_'+s.severity)}</Badge></>}</p>
        {s.source==='ai'&&kind==='disease'&&<><small>{t('confidence')}</small><Confidence v={s.confidence}/></>}
        {s.needs_expert&&s.source==='ai'&&<div className="note">⚠ {t('needs_check')}</div>}
        {s.note&&<div className="note soft">💬 {s.note}</div>}
        <Detail s={s} t={t}/>
        {s.alts.length>0&&<div className="sec"><h4>{t('other_poss')}</h4><ul>{s.alts.map((a,i)=><li key={i}>{a.name} ({Math.round(a.confidence*100)}%)</li>)}</ul></div>}
        <p className="disc">{t('disclaimer')}</p></>}
      <Ok m={msg}/><Err e={err}/>
      {user.role==='farmer'&&<div className="row">
        {s.source==='ai'&&!s.review_requested&&!s.needs_expert&&<button className="btn" onClick={ask}>🧑‍🌾 {t('ask_expert')}</button>}
        {s.review_requested&&s.source==='ai'&&<Badge kind="info">{t('asked')}</Badge>}
        <button className="btn ghost danger" onClick={del}>{t('delete')}</button></div>}
    </div></div>;
}
