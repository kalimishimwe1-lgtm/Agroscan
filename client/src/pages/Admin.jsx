import {useState,useEffect,useCallback} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {Err,Ok,Badge,Pager,date} from '../ui';
import {DISTRICTS} from '../districts';

const qs=o=>Object.entries(o).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
function useData(path){const [d,setD]=useState(null),[e,setE]=useState('');const load=useCallback(()=>api(path).then(x=>{setD(x);setE('')}).catch(x=>setE(x.message)),[path]);useEffect(()=>{load()},[load]);return {d,e,load}}

export default function Admin({user,onSite}){
  const {t}=useT();const [tab,setTab]=useState('overview');
  const T=[['overview','a_overview'],['users','a_users'],['coops','a_coops'],['diseases','a_diseases'],['payments','a_payments'],['alerts','a_alerts'],['market','a_market'],['messages','a_messages'],['settings','a_settings'],['activity','a_activity']];
  return <div className="wrap pad"><h1>{t('admin_t')}</h1>
    <div className="tabs">{T.map(([k,l])=><button key={k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{t(l)}</button>)}</div>
    {tab==='overview'&&<Overview go={setTab}/>}{tab==='users'&&<Users me={user}/>}{tab==='coops'&&<Coops/>}{tab==='diseases'&&<Diseases/>}{tab==='payments'&&<Payments/>}{tab==='alerts'&&<Alerts/>}{tab==='market'&&<MarketAdmin/>}{tab==='messages'&&<Messages/>}{tab==='settings'&&<Settings onSite={onSite}/>}{tab==='activity'&&<Activity/>}</div>;
}
const Tile=({l,v,c})=><div className="tile" style={{'--c':c}}><span>{l}</span><b>{v??0}</b></div>;
function Overview({go}){
  const {d,e}=useData('/admin/overview');if(e)return <Err e={e}/>;if(!d)return <p>…</p>;
  const mx=Math.max(1,...d.byCrop.map(x=>x.n));
  return <>
    {!d.aiEnabled&&<div className="note">⚠ AI analysis is OFF (no ANTHROPIC_API_KEY). All scans go to the agronomist queue.</div>}
    {d.scans.waiting>0&&<div className="note">🧑‍🌾 {d.scans.waiting} scans are waiting for an agronomist.</div>}
    <div className="stats"><Tile l="Users" v={d.users.total} c="#0f7a4a"/><Tile l="Farmers" v={d.users.farmers} c="#2e9e5e"/><Tile l="Agronomists" v={d.users.experts} c="#d4a017"/><Tile l="Pro plans" v={d.users.pro} c="#1f6feb"/></div>
    <div className="stats"><Tile l="Scans" v={d.scans.total} c="#0f7a4a"/><Tile l="Last 7 days" v={d.scans.week} c="#2e9e5e"/><Tile l="By AI" v={d.scans.ai} c="#1f6feb"/><Tile l="By agronomist" v={d.scans.expert} c="#d4a017"/><Tile l="New messages" v={d.newMessages} c="#c0392b"/></div>
    <div className="two"><div className="card"><h3>Top diseases found</h3>{d.topDiseases.length?<ol>{d.topDiseases.map(x=><li key={x.label}>{x.label} <b>({x.n})</b></li>)}</ol>:<p className="muted">–</p>}</div>
      <div className="card"><h3>Scans by crop</h3>{d.byCrop.map(x=><div key={x.name} className="barrow"><span>{x.name}</span><div className="hbar"><i style={{width:x.n/mx*100+'%'}}/></div><b>{x.n}</b></div>)}</div></div></>;
}
function Users({me}){
  const [f,setF]=useState({q:'',role:'',plan:'',status:'',page:1}),[add,setAdd]=useState(false),[n,setN]=useState({name:'',email:'',role:'expert'}),[msg,setMsg]=useState(''),[secret,setSecret]=useState('');
  const {d,e,load}=useData('/admin/users?'+qs(f));
  const [coops,setCoops]=useState([]);useEffect(()=>{api('/admin/coops').then(r=>setCoops(r.rows)).catch(()=>{})},[]);
  const act=async(fn)=>{setMsg('');try{await fn();await load()}catch(x){setMsg(x.message)}};
  const patch=(u,b)=>act(()=>api('/admin/users/'+u.id,{method:'PATCH',body:b}));
  return <>
    {secret&&<div className="secret"><h3>Temporary password</h3><p>Show it once to the user. It cannot be shown again.</p><code>{secret}</code><button className="btn ghost" onClick={()=>setSecret('')}>Close</button></div>}
    <Err e={msg||e}/>
    <div className="toolbar"><input placeholder="Search name or email" value={f.q} onChange={x=>setF({...f,q:x.target.value,page:1})}/>
      {[['role',['farmer','expert','manager','admin']],['plan',['free','pro']],['status',['active','disabled']]].map(([k,o])=><select key={k} value={f[k]} onChange={x=>setF({...f,[k]:x.target.value,page:1})}><option value="">{k}</option>{o.map(v=><option key={v}>{v}</option>)}</select>)}
      <button className="btn" onClick={()=>setAdd(!add)}>+ Add agronomist / user</button></div>
    {add&&<form className="card form" onSubmit={x=>{x.preventDefault();act(async()=>{const r=await api('/admin/users',{method:'POST',body:n});setSecret(r.temporaryPassword);setAdd(false);setN({name:'',email:'',role:'expert'})})}}>
      <div className="two"><label>Name<input value={n.name} onChange={x=>setN({...n,name:x.target.value})} required/></label><label>Email<input type="email" value={n.email} onChange={x=>setN({...n,email:x.target.value})} required/></label></div>
      <label>Role<select value={n.role} onChange={x=>setN({...n,role:x.target.value})}>{['expert','manager','farmer','admin'].map(v=><option key={v}>{v}</option>)}</select></label>
      {n.role==='manager'&&<label>Cooperative<select value={n.coop_id||''} onChange={x=>setN({...n,coop_id:x.target.value})} required><option value=""/>{coops.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}<button className="btn">Create</button></form>}
    {!d?<p>…</p>:<><div className="tw"><table><thead><tr><th>Name</th><th>Role</th><th>Plan</th><th>Status</th><th>Scans</th><th>Joined</th><th/></tr></thead><tbody>
      {d.rows.map(u=><tr key={u.id}><td>{u.name}<br/><small>{u.email}{u.phone&&' · '+u.phone}{u.coop&&' · 🌾 '+u.coop}</small></td>
        <td><select value={u.role} disabled={u.id===me.id} onChange={x=>patch(u,{role:x.target.value})}>{['farmer','expert','manager','admin'].map(v=><option key={v}>{v}</option>)}</select></td>
        <td><select value={u.plan} onChange={x=>patch(u,{plan:x.target.value})}><option>free</option><option>pro</option></select></td>
        <td><Badge kind={u.status==='active'?'ok':'bad'}>{u.status}</Badge></td><td>{u.scans}</td><td>{date(u.created_at)}</td>
        <td className="acts">{u.id!==me.id&&<button className="btn ghost sm" onClick={()=>{if(u.status==='active'&&!confirm('Disable this account?'))return;patch(u,{status:u.status==='active'?'disabled':'active'})}}>{u.status==='active'?'Disable':'Enable'}</button>}
          <button className="btn ghost sm" onClick={()=>{if(confirm('Create a new temporary password?'))act(async()=>{const r=await api(`/admin/users/${u.id}/reset-password`,{method:'POST'});setSecret(r.temporaryPassword)})}}>Reset password</button></td></tr>)}</tbody></table></div>
      <Pager page={d.page} total={d.total} size={d.size} onPage={p=>setF({...f,page:p})}/></>}</>;
}
const lines=a=>(a||[]).join('\n'),unl=s=>s.split('\n').map(x=>x.trim()).filter(Boolean);
function Diseases(){
  const {d,e,load}=useData('/diseases');const [crops,setCrops]=useState([]),[ed,setEd]=useState(null),[msg,setMsg]=useState('');
  useEffect(()=>{api('/crops').then(r=>setCrops(r.crops))},[]);
  const blank={name:'',scientific:'',crop_id:'',risk:'medium',description:'',symptoms:'',treatment:'',prevention:''};
  const save=async x=>{x.preventDefault();setMsg('');const b={...ed,symptoms:unl(ed.symptoms),treatment:unl(ed.treatment),prevention:unl(ed.prevention)};
    try{await api(ed.id?'/admin/diseases/'+ed.id:'/admin/diseases',{method:ed.id?'PUT':'POST',body:b});setEd(null);load()}catch(y){setMsg(y.message)}};
  return <><Err e={e||msg}/><button className="btn" onClick={()=>setEd(blank)}>+ Add disease</button>
    {ed&&<form className="card form" onSubmit={save}>
      <div className="two"><label>Name<input value={ed.name} onChange={x=>setEd({...ed,name:x.target.value})} required/></label><label>Scientific name<input value={ed.scientific||''} onChange={x=>setEd({...ed,scientific:x.target.value})}/></label></div>
      <div className="two"><label>Crop<select value={ed.crop_id} onChange={x=>setEd({...ed,crop_id:x.target.value})} required><option value=""/>{crops.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Risk<select value={ed.risk} onChange={x=>setEd({...ed,risk:x.target.value})}>{['low','medium','high'].map(v=><option key={v}>{v}</option>)}</select></label></div>
      <label>Description<textarea rows="2" value={ed.description||''} onChange={x=>setEd({...ed,description:x.target.value})}/></label>
      {['symptoms','treatment','prevention'].map(k=><label key={k}>{k} (one per line)<textarea rows="3" value={ed[k]} onChange={x=>setEd({...ed,[k]:x.target.value})}/></label>)}
      <div className="row"><button className="btn">Save</button><button type="button" className="btn ghost" onClick={()=>setEd(null)}>Cancel</button></div></form>}
    {!d?<p>…</p>:<div className="tw"><table><thead><tr><th>Disease</th><th>Crop</th><th>Risk</th><th/></tr></thead><tbody>{d.diseases.map(x=><tr key={x.id}><td>{x.name}<br/><small><i>{x.scientific}</i></small></td><td>{x.emoji} {x.crop}</td><td><Badge kind={x.risk==='high'?'bad':x.risk==='medium'?'warn':'ok'}>{x.risk}</Badge></td>
      <td className="acts"><button className="btn ghost sm" onClick={()=>{const c=crops.find(c=>c.name===x.crop);setEd({...x,crop_id:c?.id||'',symptoms:lines(x.symptoms),treatment:lines(x.treatment),prevention:lines(x.prevention)})}}>Edit</button>
        <button className="btn ghost sm danger" onClick={async()=>{if(confirm('Delete this disease?')){try{await api('/admin/diseases/'+x.id,{method:'DELETE'});load()}catch(y){setMsg(y.message)}}}}>Delete</button></td></tr>)}</tbody></table></div>}</>;
}
function Messages(){
  const {d,e,load}=useData('/admin/messages');
  const set=async(id,status)=>{await api('/admin/messages/'+id,{method:'PATCH',body:{status}});load()};
  return <><Err e={e}/>{!d?<p>…</p>:!d.rows.length?<p className="muted">–</p>:d.rows.map(m=><div key={m.id} className="card"><div className="between"><b>{m.subject}</b><Badge kind={m.status==='new'?'warn':m.status==='done'?'ok':'info'}>{m.status}</Badge></div>
    <small>{m.name} · <a href={'mailto:'+m.email}>{m.email}</a> · {date(m.created_at)}</small><p style={{whiteSpace:'pre-wrap'}}>{m.message}</p>
    <div className="row">{m.status!=='read'&&<button className="btn ghost sm" onClick={()=>set(m.id,'read')}>Mark read</button>}{m.status!=='done'&&<button className="btn ghost sm" onClick={()=>set(m.id,'done')}>Done</button>}</div></div>)}</>;
}
function Settings({onSite}){
  const {t}=useT();const [s,setS]=useState(null),[msg,setMsg]=useState(''),[ok,setOk]=useState('');
  useEffect(()=>{api('/admin/settings').then(setS).catch(e=>setMsg(e.message))},[]);
  if(!s)return <Err e={msg}/>;
  return <form className="card form" onSubmit={async x=>{x.preventDefault();setMsg('');setOk('');try{await api('/admin/settings',{method:'PUT',body:s});setOk(t('saved'));onSite()}catch(y){setMsg(y.message)}}}>
    <label className="chk"><input type="checkbox" checked={s.registration_open} onChange={x=>setS({...s,registration_open:x.target.checked})}/> <span><b>Allow new registrations</b></span></label>
    <label>Free scans per month (Free plan)<input type="number" min="0" max="1000" value={s.free_scans_per_month} onChange={x=>setS({...s,free_scans_per_month:x.target.value})}/></label>
    <div className="two"><label>Pro price (RWF)<input type="number" min="0" value={s.pro_price_rwf} onChange={x=>setS({...s,pro_price_rwf:x.target.value})}/></label><label>Pro length (days)<input type="number" min="1" max="366" value={s.pro_days} onChange={x=>setS({...s,pro_days:x.target.value})}/></label></div>
    <label>Outbreak alert after this many cases in 7 days (high-risk diseases; double for others)<input type="number" min="1" value={s.outbreak_threshold} onChange={x=>setS({...s,outbreak_threshold:x.target.value})}/></label>
    <label>Manual payment instructions (shown when MoMo is not connected)<textarea rows="3" maxLength="400" value={s.manual_pay_text} onChange={x=>setS({...s,manual_pay_text:x.target.value})} placeholder="Leave empty to use: 0791 252 294 / 0734 144 458, Ingabire Francine"/></label>
    <label>Announcement (shown at the top of every page)<textarea rows="2" maxLength="300" value={s.announcement} onChange={x=>setS({...s,announcement:x.target.value})}/></label>
    <Err e={msg}/><Ok m={ok}/><button className="btn">{t('save')}</button></form>;
}
function Activity(){
  const [p,setP]=useState(1);const {d,e}=useData('/admin/audit?page='+p);
  return <><Err e={e}/>{!d?<p>…</p>:<><div className="tw"><table><thead><tr><th>When</th><th>Action</th><th>Who</th><th>Detail</th><th>IP</th></tr></thead><tbody>{d.rows.map(r=><tr key={r.id}><td>{new Date(r.created_at).toLocaleString()}</td><td><code>{r.action}</code></td><td>{r.name||'–'}</td><td>{r.detail}</td><td>{r.ip}</td></tr>)}</tbody></table></div><Pager page={d.page} total={d.total} size={d.size} onPage={setP}/></>}</>;
}

function Payments(){
  const {d,e,load}=useData('/admin/payments');const [m,setM]=useState('');
  return <><Err e={m||e}/>{!d?<p>…</p>:<div className="tw"><table><thead><tr><th>When</th><th>User</th><th>Amount</th><th>Method</th><th>Ref</th><th>Status</th><th/></tr></thead><tbody>{d.rows.map(p=><tr key={p.id}><td>{date(p.created_at)}</td><td>{p.name}<br/><small>{p.email}</small></td><td>{p.amount.toLocaleString()} {p.currency}</td><td>{p.provider}{p.phone&&<><br/><small>{p.phone}</small></>}</td><td><code>{p.reference.slice(0,8)}</code></td>
    <td><Badge kind={p.status==='paid'?'ok':p.status==='failed'?'bad':'warn'}>{p.status}</Badge>{p.error&&<><br/><small>{p.error}</small></>}</td>
    <td>{p.status==='pending'&&<button className="btn sm" onClick={async()=>{if(confirm('Confirm that the money was received?')){try{await api(`/admin/payments/${p.id}/mark-paid`,{method:'POST'});load()}catch(x){setM(x.message)}}}}>Mark paid</button>}</td></tr>)}</tbody></table></div>}</>;
}
function Alerts(){
  const {d,e,load}=useData('/admin/alerts');const [f,setF]=useState({district:'',title:'',message:'',sms:false}),[m,setM]=useState(''),[ok,setOk]=useState('');
  return <><Err e={m||e}/><Ok m={ok}/>
    <form className="card form" onSubmit={async x=>{x.preventDefault();setM('');setOk('');try{const r=await api('/admin/alerts',{method:'POST',body:f});setOk('Alert saved. SMS sent: '+r.sms_sent);setF({district:'',title:'',message:'',sms:false});load()}catch(y){setM(y.message)}}}>
      <h3>Send an alert to a district</h3>
      <div className="two"><label>District<select value={f.district} onChange={x=>setF({...f,district:x.target.value})} required><option value=""/>{DISTRICTS.map(v=><option key={v}>{v}</option>)}</select></label><label>Title<input value={f.title} onChange={x=>setF({...f,title:x.target.value})} required maxLength="200"/></label></div>
      <label>Message (max 300 characters)<textarea rows="2" maxLength="300" value={f.message} onChange={x=>setF({...f,message:x.target.value})} required/></label>
      <label className="chk"><input type="checkbox" checked={f.sms} onChange={x=>setF({...f,sms:x.target.checked})}/> <span>Also send as SMS to farmers in this district who agreed (needs Africa's Talking keys)</span></label><button className="btn">Send</button></form>
    {!d?<p>…</p>:<div className="tw"><table><thead><tr><th>When</th><th>District</th><th>Alert</th><th>Type</th><th>SMS</th></tr></thead><tbody>{d.rows.map(a=><tr key={a.id}><td>{date(a.created_at)}</td><td>{a.district}</td><td><b>{a.title}</b><br/><small>{a.message}</small></td><td>{a.auto?'automatic':'manual'}</td><td>{a.sms_sent}</td></tr>)}</tbody></table></div>}</>;
}
function MarketAdmin(){
  const {d,e,load}=useData('/admin/listings');
  return <><Err e={e}/>{!d?<p>…</p>:<div className="tw"><table><thead><tr><th>Listing</th><th>Seller</th><th>District</th><th>Status</th><th/></tr></thead><tbody>{d.rows.map(l=><tr key={l.id}><td>{l.product}<br/><small>{l.quantity_kg} kg · {l.price_per_kg} RWF/kg</small></td><td>{l.name}<br/><small>{l.email}</small></td><td>{l.district}</td><td><Badge kind={l.status==='active'?'ok':'info'}>{l.status}</Badge></td>
    <td><button className="btn ghost sm" onClick={async()=>{await api('/admin/listings/'+l.id,{method:'PATCH',body:{status:l.status==='removed'?'active':'removed'}});load()}}>{l.status==='removed'?'Restore':'Remove'}</button></td></tr>)}</tbody></table></div>}</>;
}

function Coops(){
  const {d,e,load}=useData('/admin/coops');const [f,setF]=useState({name:'',district:''}),[m,setM]=useState(''),[ed,setEd]=useState(null);
  const run=async fn=>{setM('');try{await fn();load()}catch(x){setM(x.message)}};
  return <><Err e={m||e}/>
    <form className="card form" onSubmit={x=>{x.preventDefault();run(async()=>{await api('/admin/coops',{method:'POST',body:f});setF({name:'',district:''})})}}>
      <h3>Add a cooperative</h3><div className="two"><label>Name<input value={f.name} onChange={x=>setF({...f,name:x.target.value})} required minLength="3"/></label>
      <label>District<select value={f.district} onChange={x=>setF({...f,district:x.target.value})}><option value=""/>{DISTRICTS.map(v=><option key={v}>{v}</option>)}</select></label></div><button className="btn">Create</button>
      <p className="muted">A join code is made automatically. Then add the manager in Users (role "manager") and choose this cooperative.</p></form>
    {ed&&<form className="card form" onSubmit={x=>{x.preventDefault();run(async()=>{await api('/admin/coops/'+ed.id,{method:'PATCH',body:ed});setEd(null)})}}><div className="two"><label>Name<input value={ed.name} onChange={x=>setEd({...ed,name:x.target.value})} required/></label>
      <label>District<select value={ed.district||''} onChange={x=>setEd({...ed,district:x.target.value})}><option value=""/>{DISTRICTS.map(v=><option key={v}>{v}</option>)}</select></label></div><div className="row"><button className="btn">Save</button><button type="button" className="btn ghost" onClick={()=>setEd(null)}>Cancel</button></div></form>}
    {!d?<p>…</p>:<div className="tw"><table><thead><tr><th>Cooperative</th><th>District</th><th>Join code</th><th>Members</th><th>Managers</th><th/></tr></thead><tbody>{d.rows.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.district||'–'}</td><td><code>{c.code}</code></td><td>{c.members}</td><td>{c.managers}</td>
      <td className="acts"><button className="btn ghost sm" onClick={()=>setEd({...c})}>Edit</button><button className="btn ghost sm danger" onClick={()=>{if(confirm('Delete this cooperative?'))run(()=>api('/admin/coops/'+c.id,{method:'DELETE'}))}}>Delete</button></td></tr>)}</tbody></table></div>}</>;
}
