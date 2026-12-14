import {useState,useEffect,useRef} from 'react';
import {api,upload,shrink} from '../api';
import {useT} from '../i18n';
import {Err,Ok,go,Spinner} from '../ui';
import {queueScan} from '../offline';
export default function Scan(){
  const {t,lang}=useT();
  const [crops,setCrops]=useState([]),[crop,setCrop]=useState(0),[blob,setBlob]=useState(null),[prev,setPrev]=useState(''),[notes,setNotes]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(false),[usage,setUsage]=useState(null),[saved,setSaved]=useState('');
  const fi=useRef();
  useEffect(()=>{api('/crops').then(r=>setCrops(r.crops)).catch(e=>setErr(e.message));api('/scans?page=1').then(r=>setUsage(r.usage)).catch(()=>{})},[]);
  const pick=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;setErr('');
    try{const b=await shrink(f);setBlob(b);setPrev(p=>{if(p)URL.revokeObjectURL(p);return URL.createObjectURL(b)})}catch(x){setErr(x.message)}};
  const left=usage&&usage.limit!==null?Math.max(0,usage.limit-usage.used):null;
  const submit=async()=>{
    if(!crop)return setErr(t('pick_crop'));if(!blob)return setErr(t('pick_photo'));
    setErr('');setBusy(true);
    const fd=new FormData();fd.append('crop_id',crop);fd.append('notes',notes);fd.append('lang',lang);fd.append('image',blob,'leaf.jpg');
    const keep=async()=>{await queueScan({crop_id:crop,notes,lang,blob});setSaved(t('offline_saved'));setBlob(null);setPrev('');setNotes('');setBusy(false)};
    try{
      if(!navigator.onLine)return await keep();
      const r=await upload('/scans',fd);go('/scan/'+r.id);
    }catch(x){if(x.network){try{await keep()}catch(y){setErr(x.message);setBusy(false)}}else{setErr(x.message);setBusy(false)}}
  };
  if(busy)return <div className="wrap narrow pad center"><div className="card"><Spinner/><p>{t('analyzing')}</p></div></div>;
  return <div className="wrap narrow pad">
    <h1>{t('scan_t')}</h1>
    {usage&&<p className="usage">{usage.limit===null?t('unlimited'):<><b>{left}</b> {t('left')}</>}</p>}
    <div className="card"><h3>{t('pick_crop')}</h3>
      <div className="croppick">{crops.map(c=><button type="button" key={c.id} className={crop===c.id?'on':''} onClick={()=>setCrop(c.id)}><span>{c.emoji}</span>{lang==='rw'&&c.name_rw?c.name_rw:c.name}</button>)}</div></div>
    <div className="card"><h3>{t('pick_photo')}</h3><p className="muted">{t('photo_help')}</p>
      {prev&&<img src={prev} alt="" className="photo"/>}
      <input ref={fi} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={pick}/>
      <button type="button" className="btn ghost" onClick={()=>fi.current.click()}>📷 {prev?t('change_photo'):t('take_photo')}</button></div>
    <div className="card"><h3>{t('notes')}</h3><textarea rows="3" maxLength="500" placeholder={t('notes_ph')} value={notes} onChange={e=>setNotes(e.target.value)}/></div>
    <Err e={err}/><Ok m={saved}/>
    <button className="btn lg block" onClick={submit} disabled={left===0}>{t('analyze')}</button>
    {left===0&&<p className="note">{t('limit_hit')} <a href="#/upgrade">{t('upgrade')}</a></p>}
  </div>;
}
