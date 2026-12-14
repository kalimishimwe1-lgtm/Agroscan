import {useState,useEffect} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {Err,Badge} from '../ui';
export default function Library(){
  const {t,lang}=useT();const [crops,setCrops]=useState([]),[ds,setDs]=useState(null),[crop,setCrop]=useState(''),[q,setQ]=useState(''),[open,setOpen]=useState(null),[err,setErr]=useState('');
  useEffect(()=>{api('/crops').then(r=>setCrops(r.crops)).catch(()=>{})},[]);
  useEffect(()=>{const h=setTimeout(()=>api(`/diseases?crop_id=${crop}&q=${encodeURIComponent(q)}`).then(r=>setDs(r.diseases)).catch(e=>setErr(e.message)),250);return()=>clearTimeout(h)},[crop,q]);
  return <div className="wrap pad"><h1>{t('lib_t')}</h1><Err e={err}/>
    <div className="toolbar"><input placeholder={t('lib_search')} value={q} onChange={e=>setQ(e.target.value)}/>
      <select value={crop} onChange={e=>setCrop(e.target.value)}><option value="">{t('all_crops')}</option>{crops.map(c=><option key={c.id} value={c.id}>{c.emoji} {lang==='rw'&&c.name_rw?c.name_rw:c.name}</option>)}</select></div>
    {!ds?<p>{t('loading')}</p>:!ds.length?<p>{t('none')}</p>:<div className="libgrid">{ds.map(d=><div key={d.id} className="card lib">
      <div className="between"><b>{d.emoji} {d.name}</b><Badge kind={d.risk==='high'?'bad':d.risk==='medium'?'warn':'ok'}>{d.risk}</Badge></div>
      <small><i>{d.scientific}</i></small><p>{d.description}</p>
      <button className="btn ghost sm" onClick={()=>setOpen(open===d.id?null:d.id)}>{open===d.id?'▲':'▼'} {t('symptoms')} / {t('treatment')}</button>
      {open===d.id&&[['symptoms','symptoms'],['treatment','treatment'],['prevention','prevention']].map(([k,l])=><div className="sec" key={k}><h4>{t(l)}</h4><ul>{d[k].map((x,i)=><li key={i}>{x}</li>)}</ul></div>)}
    </div>)}</div>}
    <p className="disc">{t('disclaimer')}</p></div>;
}
