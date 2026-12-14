import {useState,useEffect,useCallback} from 'react';
import {api,download} from '../api';
import {useT} from '../i18n';
import {Err,Ok,Badge,Pager,Spinner,date} from '../ui';

function useData(path){const [d,setD]=useState(null),[e,setE]=useState('');const load=useCallback(()=>api(path).then(x=>{setD(x);setE('')}).catch(x=>setE(x.message)),[path]);useEffect(()=>{load()},[load]);return {d,e,load}}
const Tile=({l,v,c})=><div className="tile" style={{'--c':c}}><span>{l}</span><b>{v??0}</b></div>;

export default function Coop({user}){
  const {t}=useT();const [tab,setTab]=useState('overview');
  const T=[['overview','c_overview'],['members','c_members'],['scans','c_scans'],['report','c_report']];
  if(!user.coop)return <div className="wrap pad"><div className="note">{t('c_nocoop')}</div></div>;
  return <div className="wrap pad"><h1>🌾 {user.coop.name}</h1>
    <div className="tabs">{T.map(([k,l])=><button key={k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{t(l)}</button>)}</div>
    {tab==='overview'&&<Overview/>}{tab==='members'&&<Members/>}{tab==='scans'&&<Scans/>}{tab==='report'&&<Report/>}</div>;
}
function Overview(){
  const {t}=useT();const [days,setDays]=useState(30),[msg,setMsg]=useState('');
  const {d,e,load}=useData('/coop/summary?days='+days);
  if(e)return <Err e={e}/>;if(!d)return <Spinner/>;
  const mx=Math.max(1,...d.byCrop.map(x=>x.n)),s=d.scans;
  return <><Err e={msg}/>
    <div className="card"><b>{t('c_code')}:</b> <code style={{fontSize:'1.3rem',letterSpacing:'.1em'}}>{d.coop.code}</code> <button className="btn ghost sm" onClick={async()=>{if(confirm(t('c_newcode_q'))){try{await api('/coop/code',{method:'POST'});load()}catch(x){setMsg(x.message)}}}}>{t('c_newcode')}</button><p className="muted">{t('c_code_help')}</p></div>
    <div className="toolbar">{[7,30,90].map(n=><button key={n} className={'btn sm'+(days===n?'':' ghost')} onClick={()=>setDays(n)}>{n} {t('days')}</button>)}</div>
    {s.high_cases>0&&<div className="note">⚠ {s.high_cases} {t('c_high_note')}</div>}
    {s.waiting>0&&<div className="note soft">🧑‍🌾 {s.waiting} {t('c_waiting')}</div>}
    <div className="stats"><Tile l={t('c_members')} v={d.members} c="#0f7a4a"/><Tile l={t('c_active')} v={s.active_members} c="#2e9e5e"/><Tile l={t('c_scans')} v={s.total} c="#1f6feb"/><Tile l={t('c_cases')} v={s.cases} c="#d4a017"/><Tile l={t('healthy')} v={s.healthy} c="#2e9e5e"/></div>
    <div className="two"><div className="card"><h3>{t('c_top')}</h3>{d.top.length?<ol>{d.top.map(x=><li key={x.label}>{x.label} <b>({x.n})</b> {x.risk==='high'&&<Badge kind="bad">{x.risk}</Badge>}</li>)}</ol>:<p className="muted">{t('no_cases')}</p>}</div>
      <div className="card"><h3>{t('c_bycrop')}</h3>{d.byCrop.length?d.byCrop.map(x=><div key={x.name} className="barrow"><span>{x.name}</span><div className="hbar"><i style={{width:x.n/mx*100+'%'}}/></div><b>{x.n}</b></div>):<p className="muted">{t('none')}</p>}</div></div></>;
}
function Members(){
  const {t}=useT();const {d,e,load}=useData('/coop/members'),[m,setM]=useState('');
  return <><Err e={m||e}/><p className="muted">{t('c_privacy')}</p>
    {!d?<Spinner/>:!d.rows.length?<div className="card">{t('c_nomembers')}</div>:<div className="tw"><table><thead><tr><th>{t('name')}</th><th>{t('phone')}</th><th>{t('district')}</th><th>{t('c_scans')}</th><th>{t('c_last')}</th><th/></tr></thead><tbody>
      {d.rows.map(x=><tr key={x.id}><td>{x.name} {x.high_recent>0&&<Badge kind="bad">⚠ {t('c_attention')}</Badge>}</td><td>{x.phone?<a href={'tel:'+x.phone}>{x.phone}</a>:'–'}</td><td>{x.district||'–'}</td><td>{x.scans}</td><td>{x.last_label?`${x.last_label==='Healthy'?t('healthy'):x.last_label}`:'–'}<br/><small>{date(x.last_scan)}</small></td>
        <td><button className="btn ghost sm danger" onClick={async()=>{if(confirm(t('c_remove_q'))){try{await api('/coop/members/'+x.id,{method:'DELETE'});load()}catch(y){setM(y.message)}}}}>{t('c_remove')}</button></td></tr>)}</tbody></table></div>}</>;
}
function Scans(){
  const {t}=useT();const [p,setP]=useState(1);const {d,e}=useData('/coop/scans?page='+p);
  return <><Err e={e}/>{!d?<Spinner/>:!d.rows.length?<p className="muted">{t('none')}</p>:<><div className="list">{d.rows.map(s=><a key={s.id} className="card item" href={'#/scan/'+s.id}><span className="big">{s.emoji}</span><div><b>{s.member}</b><br/><small>{s.crop} · {date(s.created_at)}</small></div>
    <div className="grow">{s.label?(s.label==='Healthy'?t('healthy'):s.label):t('st_'+s.status)}</div>{s.needs_expert&&s.source!=='expert'&&<Badge kind="warn">?</Badge>}{s.source==='expert'&&<Badge kind="ok">✔</Badge>}</a>)}</div><Pager page={d.page} total={d.total} size={d.size} onPage={setP}/></>}</>;
}
function Report(){
  const {t}=useT();const now=new Date(),[m,setM]=useState(now.toISOString().slice(0,7)),[err,setErr]=useState(''),[ok,setOk]=useState('');
  return <div className="card form"><h3>{t('c_report')}</h3><p className="muted">{t('c_report_help')}</p>
    <label>{t('c_month')}<input type="month" value={m} onChange={e=>setM(e.target.value)}/></label><Err e={err}/><Ok m={ok}/>
    <button className="btn" onClick={async()=>{setErr('');setOk('');try{await download('/coop/report.csv?month='+m,`cooperative-${m}.csv`);setOk(t('saved'))}catch(x){setErr(x.message)}}}>⬇ {t('c_download')}</button></div>;
}
