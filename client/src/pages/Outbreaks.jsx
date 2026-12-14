import {useState,useEffect} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {Err,Spinner,date} from '../ui';
const W=420,H=360,LON=[28.8,30.95],LAT=[-1.1,-2.9];
const X=lon=>(lon-LON[0])/(LON[1]-LON[0])*(W-40)+20,Y=lat=>(LAT[0]-lat)/(LAT[0]-LAT[1])*(H-40)+20;
export default function Outbreaks({user}){
  const {t}=useT();const [days,setDays]=useState(30),[d,setD]=useState(null),[al,setAl]=useState([]),[err,setErr]=useState(''),[sel,setSel]=useState(null);
  useEffect(()=>{setD(null);api('/outbreaks?days='+days).then(r=>setD(r.districts)).catch(e=>setErr(e.message))},[days]);
  useEffect(()=>{api('/alerts').then(r=>setAl(r.rows)).catch(()=>{})},[]);
  const max=Math.max(1,...(d||[]).map(x=>x.cases)),ranked=(d||[]).filter(x=>x.cases>0).sort((a,b)=>b.cases-a.cases);
  const info=sel&&d?.find(x=>x.district===sel);
  return <div className="wrap pad"><h1>{t('out_t')}</h1><p className="muted">{t('out_sub')}</p><Err e={err}/>
    {al.length>0&&<div className="alerts">{al.map(a=><div key={a.id} className="note">🔔 <b>{a.title}</b><br/>{a.message} <small>({a.district}, {date(a.created_at)})</small></div>)}</div>}
    <div className="toolbar">{[7,30,90].map(n=><button key={n} className={'btn sm'+(days===n?'':' ghost')} onClick={()=>setDays(n)}>{n} {t('days')}</button>)}</div>
    {!d?<Spinner/>:<div className="mapgrid">
      <div className="card"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="map" className="map">
        <rect width={W} height={H} rx="14" fill="var(--gl)"/>
        {d.map(x=><g key={x.district} onClick={()=>setSel(x.district)} style={{cursor:'pointer'}}>
          <circle cx={X(x.lon)} cy={Y(x.lat)} r={x.cases?8+Math.sqrt(x.cases/max)*22:4} fill={x.high?'#c0392b':x.cases?'#e0a030':'#9bb2a5'} fillOpacity={x.cases?.65:.5} stroke="#fff" strokeWidth="1.5"/>
          {(x.cases>0||sel===x.district)&&<text x={X(x.lon)} y={Y(x.lat)+3} textAnchor="middle" fontSize="9" fontWeight="700" fill="#14231b">{x.cases||''}</text>}
          <text x={X(x.lon)} y={Y(x.lat)+(x.cases?8+Math.sqrt(x.cases/max)*22+10:14)} textAnchor="middle" fontSize="7.5" fill="var(--mu)">{x.district}</text></g>)}
      </svg><p className="disc">{t('map_note')}</p></div>
      <div><h3>{info?info.district:t('top_districts')}</h3>
        {info?<div className="card"><p><b>{info.cases}</b> {t('cases')}</p>{info.top.map(x=><p key={x.label}>{x.label}: <b>{x.n}</b></p>)}{!info.cases&&<p className="muted">{t('no_cases')}</p>}</div>
        :ranked.length?<div className="list">{ranked.slice(0,10).map(x=><button key={x.district} className="card item btnlike" onClick={()=>setSel(x.district)}><div className="grow"><b>{x.district}</b><br/><small>{x.top.map(y=>`${y.label} (${y.n})`).join(', ')}</small></div><b>{x.cases}</b></button>)}</div>:<p className="muted">{t('no_cases')}</p>}
        {info&&<button className="btn ghost sm" onClick={()=>setSel(null)}>‹ {t('back')}</button>}</div></div>}
  </div>;
}
