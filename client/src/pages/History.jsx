import {useState,useEffect} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {Err,Badge,Pager,date} from '../ui';
import {pendingScans,flushQueue} from '../offline';
import {upload} from '../api';
export function statusBadge(s,t){const k=s.status==='completed'?(s.label==='Healthy'?'ok':s.needs_expert?'warn':'info'):s.status==='failed'?'bad':'warn';return <Badge kind={k}>{t('st_'+s.status)}</Badge>}
export default function History(){
  const {t}=useT();const [d,setD]=useState(null),[p,setP]=useState(1),[err,setErr]=useState('');
  const [pend,setPend]=useState([]);
  const load=()=>{api('/scans?page='+p).then(setD).catch(e=>setErr(e.message));pendingScans().then(setPend)};
  useEffect(load,[p]);
  useEffect(()=>{window.addEventListener('agro-queue',load);return()=>window.removeEventListener('agro-queue',load)},[p]);
  return <div className="wrap pad"><h1>{t('history_t')}</h1><Err e={err}/>
    {pend.length>0&&<div className="note">📴 {pend.length} {t('pending_scans')} <button className="btn sm" onClick={()=>flushQueue(upload).then(load)}>{t('send_now')}</button></div>}
    {!d?<p>{t('loading')}</p>:!d.rows.length?<div className="card center"><p>{t('none')}</p><a className="btn" href="#/scan">{t('nav_scan')}</a></div>:<>
      <div className="list">{d.rows.map(s=><a key={s.id} className="card item" href={'#/scan/'+s.id}><span className="big">{s.crop_emoji}</span>
        <div><b>{s.crop}</b><br/><small>{date(s.created_at)}</small></div>
        <div className="grow">{s.label?(s.label==='Healthy'?t('healthy'):s.label):'–'}</div>{statusBadge(s,t)}</a>)}</div>
      <Pager page={d.page} total={d.total} size={d.size} onPage={setP}/></>}</div>;
}
