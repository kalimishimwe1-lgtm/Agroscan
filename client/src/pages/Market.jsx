import {useState,useEffect} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {DISTRICTS} from '../districts';
import {Err,Ok,Badge,Pager,date} from '../ui';
export default function Market({user}){
  const {t,lang}=useT();
  const [crops,setCrops]=useState([]),[f,setF]=useState({crop_id:'',district:'',q:'',page:1}),[d,setD]=useState(null),[mine,setMine]=useState([]),[tab,setTab]=useState('browse'),[err,setErr]=useState(''),[contact,setContact]=useState({}),[form,setForm]=useState(null),[ok,setOk]=useState('');
  const qs=Object.entries(f).filter(([,v])=>v!=='').map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
  const load=()=>{api('/market?'+qs).then(setD).catch(e=>setErr(e.message));api('/market/mine').then(r=>setMine(r.rows)).catch(()=>{})};
  useEffect(()=>{api('/crops').then(r=>setCrops(r.crops))},[]);useEffect(load,[qs]);
  const blank={crop_id:'',product:'',quantity_kg:'',price_per_kg:'',district:user.district||'',description:''};
  const save=async e=>{e.preventDefault();setErr('');try{await api(form.id?'/market/'+form.id:'/market',{method:form.id?'PATCH':'POST',body:form});setForm(null);setOk(t('saved'));load()}catch(x){setErr(x.message)}};
  const reveal=async id=>{try{const r=await api(`/market/${id}/contact`);setContact(c=>({...c,[id]:r}))}catch(x){setErr(x.message)}};
  const setStatus=async(id,status)=>{await api('/market/'+id,{method:'PATCH',body:{status}});load()};
  const Card=({l})=><div className="card lib"><div className="between"><b>{l.emoji} {l.product}</b>{l.status!=='active'&&<Badge kind="info">{l.status}</Badge>}</div>
    <p className="price">{l.price_per_kg.toLocaleString()} RWF/kg <small>· {l.quantity_kg.toLocaleString()} kg</small></p><small>📍 {l.district} · {l.seller} · {date(l.created_at)}</small>{l.description&&<p>{l.description}</p>}
    {l.mine?<div className="row"><button className="btn ghost sm" onClick={()=>setForm({...l})}>{t('edit')}</button><button className="btn ghost sm" onClick={()=>setStatus(l.id,l.status==='sold'?'active':'sold')}>{l.status==='sold'?t('relist'):t('mark_sold')}</button><button className="btn ghost sm danger" onClick={async()=>{if(confirm(t('delete_confirm_l'))){await api('/market/'+l.id,{method:'DELETE'});load()}}}>{t('delete')}</button></div>
      :contact[l.id]?<p className="okmsg">📞 {contact[l.id].name}: <a href={'tel:'+contact[l.id].phone}>{contact[l.id].phone}</a></p>:<button className="btn sm" onClick={()=>reveal(l.id)}>📞 {t('contact_seller')}</button>}</div>;
  return <div className="wrap pad"><h1>{t('market_t')}</h1><p className="muted">{t('market_sub')}</p><Err e={err}/><Ok m={ok}/>
    <div className="tabs"><button className={tab==='browse'?'on':''} onClick={()=>setTab('browse')}>{t('browse')}</button><button className={tab==='mine'?'on':''} onClick={()=>setTab('mine')}>{t('my_listings')} ({mine.length})</button>
      <button className="btn sm" onClick={()=>{setForm(blank);setTab('mine')}}>+ {t('sell')}</button></div>
    {form&&<form className="card form" onSubmit={save}>
      <div className="two"><label>{t('crop')}<select value={form.crop_id} onChange={e=>setForm({...form,crop_id:e.target.value})} required><option value=""/>{crops.map(c=><option key={c.id} value={c.id}>{c.emoji} {lang==='rw'&&c.name_rw?c.name_rw:c.name}</option>)}</select></label>
        <label>{t('product')}<input value={form.product} onChange={e=>setForm({...form,product:e.target.value})} required placeholder="Ibirayi / Kinigi"/></label></div>
      <div className="two"><label>{t('qty')}<input type="number" min="1" value={form.quantity_kg} onChange={e=>setForm({...form,quantity_kg:e.target.value})} required/></label><label>{t('price_kg')}<input type="number" min="1" value={form.price_per_kg} onChange={e=>setForm({...form,price_per_kg:e.target.value})} required/></label></div>
      <label>{t('district')}<select value={form.district} onChange={e=>setForm({...form,district:e.target.value})} required><option value=""/>{DISTRICTS.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>{t('description')}<textarea rows="2" maxLength="500" value={form.description||''} onChange={e=>setForm({...form,description:e.target.value})}/></label>
      <div className="row"><button className="btn">{t('save')}</button><button type="button" className="btn ghost" onClick={()=>setForm(null)}>{t('cancel')}</button></div></form>}
    {tab==='browse'?<>
      <div className="toolbar"><input placeholder={t('lib_search')} value={f.q} onChange={e=>setF({...f,q:e.target.value,page:1})}/>
        <select value={f.crop_id} onChange={e=>setF({...f,crop_id:e.target.value,page:1})}><option value="">{t('all_crops')}</option>{crops.map(c=><option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select>
        <select value={f.district} onChange={e=>setF({...f,district:e.target.value,page:1})}><option value="">{t('all_districts')}</option>{DISTRICTS.map(x=><option key={x}>{x}</option>)}</select></div>
      {!d?<p>{t('loading')}</p>:!d.rows.length?<p className="muted">{t('none')}</p>:<><div className="libgrid">{d.rows.map(l=><Card key={l.id} l={l}/>)}</div><Pager page={d.page} total={d.total} size={d.size} onPage={p=>setF({...f,page:p})}/></>}</>
      :<div className="libgrid">{mine.length?mine.map(l=><Card key={l.id} l={l}/>):<p className="muted">{t('none')}</p>}</div>}
    <p className="disc">{t('market_disc')}</p></div>;
}
