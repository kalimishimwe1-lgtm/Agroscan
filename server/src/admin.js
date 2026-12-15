import {Router} from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import {pool,audit} from './db.js';
import {requireAuth,forget} from './auth.js';
import {getSettings,saveSettings} from './settings.js';
import {clean,isEmail,page,list,parseList,genCode} from './rules.js';
import {grant} from './payments.js';
import {notifyDistrict} from './outbreak.js';
import {districtOf} from './districts.js';
const r=Router();
r.use(requireAuth(['admin']));
const id=req=>+req.params.id;
const like=q=>'%'+String(q).replace(/[%_\\]/g,'').slice(0,60)+'%';
const pw=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';return Array.from({length:12},()=>a[crypto.randomInt(a.length)]).join('')};

r.get('/overview',async(req,res)=>{
  const [[u]]=await pool.query("SELECT COUNT(*) total,COUNT(*) FILTER(WHERE role='farmer') farmers,COUNT(*) FILTER(WHERE role='expert') experts,COUNT(*) FILTER(WHERE plan='pro') pro,COUNT(*) FILTER(WHERE status='disabled') disabled FROM users");
  const [[s]]=await pool.query("SELECT COUNT(*) total,COUNT(*) FILTER(WHERE source='ai') ai,COUNT(*) FILTER(WHERE source='expert') expert,COUNT(*) FILTER(WHERE needs_expert=1 AND status IN('queued','completed') AND (source IS NULL OR source='ai')) waiting,COUNT(*) FILTER(WHERE created_at>=NOW()-INTERVAL '7 days') week FROM scans");
  const [[m]]=await pool.query("SELECT COUNT(*) n FROM contact_messages WHERE status='new'");
  const [top]=await pool.query("SELECT label,COUNT(*) n FROM scans WHERE status='completed' AND label IS NOT NULL AND label NOT IN('Healthy','Not a crop plant','Unclear') GROUP BY label ORDER BY n DESC LIMIT 5");
  const [byc]=await pool.query("SELECT c.name,COUNT(*) n FROM scans s JOIN crops c ON c.id=s.crop_id GROUP BY c.id ORDER BY n DESC");
  res.json({users:u,scans:s,newMessages:m.n,topDiseases:top,byCrop:byc,aiEnabled:!!process.env.ANTHROPIC_API_KEY});
});
// users
r.get('/users',async(req,res)=>{
  const w=[],p=[];
  if(req.query.q){w.push('(name ILIKE ? OR email ILIKE ?)');p.push(like(req.query.q),like(req.query.q))}
  for(const k of ['role','plan','status'])if(req.query[k]){w.push(k+'=?');p.push(String(req.query[k]))}
  const pg=page(req.query.page),W=w.length?'WHERE '+w.join(' AND '):'';
  const [[t]]=await pool.query('SELECT COUNT(*) n FROM users '+W,p);
  const [rows]=await pool.query(`SELECT id,name,email,phone,district,role,plan,status,coop_id,(SELECT name FROM cooperatives c WHERE c.id=users.coop_id) coop,created_at,(SELECT COUNT(*) FROM scans s WHERE s.user_id=users.id) scans FROM users ${W} ORDER BY id DESC LIMIT ? OFFSET ?`,[...p,pg.limit,pg.offset]);
  res.json({rows,total:t.n,page:pg.page,size:pg.limit});
});
r.post('/users',async(req,res)=>{
  const b=req.body||{},name=clean(b.name,120),email=clean(b.email,190).toLowerCase(),role=['farmer','expert','admin','manager'].includes(b.role)?b.role:'farmer';
  if(name.length<2||!isEmail(email))return res.status(400).json({error:'Enter a name and a valid email.'});
  let coopId=null;if(role==='manager'||b.coop_id){const [[c]]=await pool.query('SELECT id FROM cooperatives WHERE id=?',[+b.coop_id]);if(!c)return res.status(400).json({error:'Choose the cooperative for this manager.'});coopId=c.id}
  const p=pw();
  try{await pool.query('INSERT INTO users(name,email,password_hash,role,coop_id) VALUES(?,?,?,?,?)',[name,email,await bcrypt.hash(p,10),role,coopId])}
  catch(e){if(e.code==='23505')return res.status(409).json({error:'This email already exists.'});throw e}
  await audit(req,'user_created',email+' '+role);res.status(201).json({temporaryPassword:p});
});
r.patch('/users/:id',async(req,res)=>{
  const [[t]]=await pool.query('SELECT id,role,status FROM users WHERE id=?',[id(req)]);if(!t)return res.status(404).json({error:'User not found.'});
  const b=req.body||{},c=[],v=[];
  const [[{n}]]=await pool.query("SELECT COUNT(*) n FROM users WHERE role='admin' AND status='active'");
  if(b.coop_id!==undefined){if(b.coop_id===null||b.coop_id===''){c.push('coop_id=NULL')}else{const [[co]]=await pool.query('SELECT id FROM cooperatives WHERE id=?',[+b.coop_id]);if(!co)return res.status(400).json({error:'Cooperative not found.'});c.push('coop_id=?');v.push(co.id)}}
  if(b.role&&['farmer','expert','admin','manager'].includes(b.role)){
    if(t.id===req.user.id&&b.role!=='admin')return res.status(400).json({error:'You cannot remove your own administrator role.'});
    if(t.role==='admin'&&b.role!=='admin'&&n<=1)return res.status(400).json({error:'At least one active administrator is needed.'});
    c.push('role=?');v.push(b.role)}
  if(b.plan&&['free','pro'].includes(b.plan)){c.push('plan=?');v.push(b.plan)}
  if(b.status&&['active','disabled'].includes(b.status)){
    if(b.status==='disabled'&&t.id===req.user.id)return res.status(400).json({error:'You cannot disable your own account.'});
    if(b.status==='disabled'&&t.role==='admin'&&n<=1)return res.status(400).json({error:'At least one active administrator is needed.'});
    c.push('status=?');v.push(b.status)}
  if(!c.length)return res.status(400).json({error:'Nothing to change.'});
  await pool.query(`UPDATE users SET ${c.join(',')} WHERE id=?`,[...v,t.id]);forget(t.id);await audit(req,'user_changed','user '+t.id+' '+JSON.stringify(b).slice(0,200));res.json({ok:true});
});
r.post('/users/:id/reset-password',async(req,res)=>{
  const p=pw(),[x]=await pool.query('UPDATE users SET password_hash=? WHERE id=?',[await bcrypt.hash(p,10),id(req)]);
  if(!x.affectedRows)return res.status(404).json({error:'User not found.'});await audit(req,'password_reset','user '+id(req));res.json({temporaryPassword:p});
});
// cooperatives
r.get('/coops',async(req,res)=>{const [rows]=await pool.query("SELECT c.*,(SELECT COUNT(*) FROM users u WHERE u.coop_id=c.id AND u.role='farmer') members,(SELECT COUNT(*) FROM users u WHERE u.coop_id=c.id AND u.role='manager') managers FROM cooperatives c ORDER BY c.name");res.json({rows})});
r.post('/coops',async(req,res)=>{
  const name=clean(req.body?.name,150),district=districtOf(req.body?.district);
  if(name.length<3)return res.status(400).json({error:'Enter the cooperative name.'});
  for(let i=0;i<5;i++){
    try{await pool.query('INSERT INTO cooperatives(name,district,code) VALUES(?,?,?)',[name,district,genCode(n=>crypto.randomInt(n))]);await audit(req,'coop_created',name);return res.status(201).json({ok:true})}
    catch(e){if(e.code==='23505'&&/name/i.test(e.message))return res.status(409).json({error:'A cooperative with this name exists.'});if(e.code!=='23505')throw e}
  }
  res.status(500).json({error:'Try again.'});
});
r.patch('/coops/:id',async(req,res)=>{
  const name=clean(req.body?.name,150),district=districtOf(req.body?.district);
  if(name.length<3)return res.status(400).json({error:'Enter the cooperative name.'});
  try{const [x]=await pool.query('UPDATE cooperatives SET name=?,district=? WHERE id=?',[name,district,id(req)]);if(!x.affectedRows)return res.status(404).json({error:'Not found.'})}
  catch(e){if(e.code==='23505')return res.status(409).json({error:'A cooperative with this name exists.'});throw e}
  await audit(req,'coop_changed',name);res.json({ok:true});
});
r.delete('/coops/:id',async(req,res)=>{
  const [[{n}]]=await pool.query('SELECT COUNT(*) n FROM users WHERE coop_id=?',[id(req)]);
  if(n)return res.status(409).json({error:'This cooperative still has members or managers. Move or remove them first.'});
  await pool.query('DELETE FROM cooperatives WHERE id=?',[id(req)]);await audit(req,'coop_deleted','coop '+id(req));res.json({ok:true});
});
// diseases (the knowledge base)
const dBody=async b=>{
  const name=clean(b.name,150);if(name.length<3)return {error:'Enter the disease name.'};
  const [[c]]=await pool.query('SELECT id FROM crops WHERE id=?',[+b.crop_id]);if(!c)return {error:'Choose the crop.'};
  return {v:[c.id,name,clean(b.scientific,200)||null,['low','medium','high'].includes(b.risk)?b.risk:'medium',clean(b.description,1500),JSON.stringify(list(b.symptoms)),JSON.stringify(list(b.treatment)),JSON.stringify(list(b.prevention))]};
};
r.post('/diseases',async(req,res)=>{
  const x=await dBody(req.body||{});if(x.error)return res.status(400).json({error:x.error});
  try{await pool.query('INSERT INTO diseases(crop_id,name,scientific,risk,description,symptoms,treatment,prevention) VALUES(?,?,?,?,?,?,?,?)',x.v)}
  catch(e){if(e.code==='23505')return res.status(409).json({error:'A disease with this name exists.'});throw e}
  await audit(req,'disease_added',x.v[1]);res.status(201).json({ok:true});
});
r.put('/diseases/:id',async(req,res)=>{
  const x=await dBody(req.body||{});if(x.error)return res.status(400).json({error:x.error});
  const [u]=await pool.query('UPDATE diseases SET crop_id=?,name=?,scientific=?,risk=?,description=?,symptoms=?,treatment=?,prevention=? WHERE id=?',[...x.v,id(req)]);
  if(!u.affectedRows)return res.status(404).json({error:'Disease not found.'});await audit(req,'disease_changed',x.v[1]);res.json({ok:true});
});
r.delete('/diseases/:id',async(req,res)=>{
  await pool.query('UPDATE scans SET disease_id=NULL WHERE disease_id=?',[id(req)]);await pool.query('DELETE FROM diseases WHERE id=?',[id(req)]);
  await audit(req,'disease_deleted','disease '+id(req));res.json({ok:true});
});
// messages
r.get('/messages',async(req,res)=>{const [rows]=await pool.query('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 200');res.json({rows})});
r.patch('/messages/:id',async(req,res)=>{
  if(!['new','read','done'].includes(req.body?.status))return res.status(400).json({error:'Invalid status.'});
  await pool.query('UPDATE contact_messages SET status=? WHERE id=?',[req.body.status,id(req)]);res.json({ok:true});
});
// settings and log
r.get('/settings',async(req,res)=>{const s=await getSettings();res.json({registration_open:s.registration_open==='1',free_scans_per_month:+s.free_scans_per_month,announcement:s.announcement,pro_price_rwf:+s.pro_price_rwf,pro_days:+s.pro_days,outbreak_threshold:+s.outbreak_threshold,manual_pay_text:s.manual_pay_text})});
r.put('/settings',async(req,res)=>{
  const b=req.body||{},o={};
  if(b.registration_open!==undefined)o.registration_open=b.registration_open?'1':'0';
  if(b.free_scans_per_month!==undefined){const n=parseInt(b.free_scans_per_month);if(!(n>=0&&n<=1000))return res.status(400).json({error:'Free scans must be between 0 and 1000.'});o.free_scans_per_month=n}
  for(const [k,lo,hi] of [['pro_price_rwf',0,10000000],['pro_days',1,366],['outbreak_threshold',1,1000]])if(b[k]!==undefined){const n=parseInt(b[k]);if(!(n>=lo&&n<=hi))return res.status(400).json({error:k+' must be between '+lo+' and '+hi+'.'});o[k]=n}
  if(b.manual_pay_text!==undefined)o.manual_pay_text=clean(b.manual_pay_text,400);
  if(b.announcement!==undefined){const t=clean(b.announcement,300);o.announcement=t}
  await saveSettings(o);await audit(req,'settings_changed',Object.keys(o).join(','));res.json({ok:true});
});
// payments, alerts, marketplace moderation
r.get('/payments',async(req,res)=>{const [rows]=await pool.query('SELECT p.id,p.provider,p.amount,p.currency,p.plan_days,p.status,p.phone,p.reference,p.error,p.created_at,p.paid_at,u.name,u.email FROM payments p JOIN users u ON u.id=p.user_id ORDER BY p.id DESC LIMIT 200');res.json({rows})});
r.post('/payments/:id/mark-paid',async(req,res)=>{
  if(!(await grant(id(req))))return res.status(400).json({error:'This payment is not waiting.'});
  await audit(req,'payment_marked_paid','payment '+id(req));res.json({ok:true});
});
r.get('/alerts',async(req,res)=>{const [rows]=await pool.query('SELECT a.*,d.name AS disease FROM alerts a LEFT JOIN diseases d ON d.id=a.disease_id ORDER BY a.id DESC LIMIT 100');res.json({rows})});
r.post('/alerts',async(req,res)=>{
  const b=req.body||{},district=districtOf(b.district),title=clean(b.title,200),message=clean(b.message,300);
  if(!district||title.length<3||message.length<5)return res.status(400).json({error:'Choose a district and write a title and a message.'});
  const [x]=await pool.query('INSERT INTO alerts(district,title,message,auto) VALUES(?,?,?,0) RETURNING id',[district,title,message]);
  const sent=b.sms?await notifyDistrict(x.insertId,district,'AgroScan: '+title+'. '+message):0;
  await audit(req,'alert_sent',district+' sms '+sent);res.status(201).json({id:x.insertId,sms_sent:sent});
});
r.get('/listings',async(req,res)=>{const [rows]=await pool.query("SELECT l.id,l.product,l.quantity_kg,l.price_per_kg,l.district,l.status,l.created_at,u.name,u.email FROM listings l JOIN users u ON u.id=l.user_id ORDER BY l.id DESC LIMIT 200");res.json({rows})});
r.patch('/listings/:id',async(req,res)=>{
  if(!['active','removed'].includes(req.body?.status))return res.status(400).json({error:'Invalid status.'});
  await pool.query('UPDATE listings SET status=? WHERE id=?',[req.body.status,id(req)]);await audit(req,'listing_moderated','listing '+id(req)+' '+req.body.status);res.json({ok:true});
});
r.get('/audit',async(req,res)=>{
  const pg=page(req.query.page,50);
  const [[t]]=await pool.query('SELECT COUNT(*) n FROM audit_log');
  const [rows]=await pool.query('SELECT a.id,a.action,a.detail,a.ip,a.created_at,u.name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT ? OFFSET ?',[pg.limit,pg.offset]);
  res.json({rows,total:t.n,page:pg.page,size:pg.limit});
});
export default r;
