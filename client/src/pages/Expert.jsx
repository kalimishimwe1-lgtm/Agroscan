import {useState,useEffect} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {Err,Ok,AuthImg,Badge,date} from '../ui';
export default function Expert(){
  const {t}=useT();const [q,setQ]=useState(null),[done,setDone]=useState([]),[sel,setSel]=useState(null),[err,setErr]=useState(''),[ok,setOk]=useState('');
  const load=()=>{api('/expert/queue').then(r=>setQ(r.rows)).catch(e=>setErr(e.message));api('/expert/done').then(r=>setDone(r.rows)).catch(()=>{})};
  useEffect(load,[]);
  return <div className="wrap pad"><h1>{t('expert_t')}</h1><Err e={err}/><Ok m={ok}/>
    <div className="expgrid">
      <div><h3>{t('queue')} {q&&`(${q.length})`}</h3>
        {!q?<p>{t('loading')}</p>:!q.length?<p className="muted">{t('none')}</p>:<div className="list">{q.map(s=><button key={s.id} className={'card item btnlike'+(sel?.id===s.id?' on':'')} onClick={()=>{setSel(s);setOk('')}}>
          <span className="big">{s.crop_emoji}</span><div><b>{s.crop}</b><br/><small>{date(s.created_at)} · {s.user?.name}</small></div>{s.review_requested&&<Badge kind="info">★</Badge>}</button>)}</div>}
        <h3 style={{marginTop:24}}>{t('done_by_me')}</h3>
        <div className="list">{done.slice(0,10).map(s=><div key={s.id} className="card item"><span className="big">{s.crop_emoji}</span><div className="grow"><b>{s.label}</b><br/><small>{date(s.completed_at)}</small></div></div>)}</div></div>
      <div>{sel?<Review key={sel.id} s={sel} t={t} onDone={()=>{setSel(null);setOk(t('saved'));load()}} onErr={setErr}/>:null}</div></div></div>;
}
function Review({s,t,onDone,onErr}){
  const [ds,setDs]=useState([]),[f,setF]=useState({result:'disease',disease_id:'',other:'',severity:'',note:''}),[busy,setBusy]=useState(false);
  useEffect(()=>{api('/diseases?crop_id='+s.crop_id).then(r=>setDs(r.diseases))},[s.crop_id]);
  const submit=async e=>{e.preventDefault();onErr('');setBusy(true);
    try{await api(`/expert/scans/${s.id}/review`,{method:'POST',body:{result:f.result,disease_id:f.result==='disease'?f.disease_id:undefined,other:f.result==='other'?f.other:undefined,severity:f.severity,note:f.note}});onDone()}catch(x){onErr(x.message);setBusy(false)}};
  return <form className="card form" onSubmit={submit}>
    <AuthImg id={s.id}/>
    <p className="muted">{s.crop_emoji} {s.crop} · {t('farmer')}: {s.user?.name} {s.user?.phone&&`· ${s.user.phone}`} {s.user?.district&&`· ${s.user.district}`}</p>
    {s.notes&&<p>“{s.notes}”</p>}
    {s.label&&<div className="note soft">{t('ai_said')}: <b>{s.label}</b> {s.confidence!=null&&`(${Math.round(s.confidence*100)}%)`}{s.note&&<><br/>{s.note}</>}</div>}
    {s.error&&<small className="muted">{s.error}</small>}
    <h4>{t('pick_result')}</h4>
    <select value={f.result} onChange={e=>setF({...f,result:e.target.value})}><option value="disease">{t('disease')}</option><option value="healthy">{t('r_healthy')}</option><option value="other">{t('r_other')}</option></select>
    {f.result==='disease'&&<select value={f.disease_id} onChange={e=>setF({...f,disease_id:e.target.value})} required><option value=""/>{ds.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>}
    {f.result==='other'&&<input value={f.other} onChange={e=>setF({...f,other:e.target.value})} required maxLength="150"/>}
    {f.result!=='healthy'&&<select value={f.severity} onChange={e=>setF({...f,severity:e.target.value})}><option value="">{t('severity')}</option>{['mild','moderate','severe'].map(x=><option key={x} value={x}>{t('sev_'+x)}</option>)}</select>}
    <label>{t('expert_note')}<textarea rows="3" maxLength="800" value={f.note} onChange={e=>setF({...f,note:e.target.value})}/></label>
    <button className="btn lg" disabled={busy}>{t('submit_review')}</button></form>;
}
