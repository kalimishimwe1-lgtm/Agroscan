import {Router} from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {pool,audit} from './db.js';
import {getSettings} from './settings.js';
import {clean,isEmail,normalizePhone,effectivePlan,cleanCode} from './rules.js';
import {districtOf} from './districts.js';

const live=new Map();export const forget=id=>live.delete(+id);
async function current(id){
  const h=live.get(id);if(h&&Date.now()-h.at<10000)return h.u;
  const [[u]]=await pool.query('SELECT u.id,u.name,u.email,u.phone,u.district,u.role,u.plan,u.plan_until,u.sms_optin,u.status,u.coop_id,c.name AS coop_name FROM users u LEFT JOIN cooperatives c ON c.id=u.coop_id WHERE u.id=?',[id]);
  if(u)u.plan=effectivePlan(u.plan,u.plan_until);
  live.set(id,{u,at:Date.now()});return u;
}
// roles: array of allowed roles, or omitted = any signed-in user
export const requireAuth=roles=>async(req,res,next)=>{
  try{
    const m=/^Bearer (.+)$/.exec(req.headers.authorization||'');
    if(!m)return res.status(401).json({error:'Please log in.'});
    let t;try{t=jwt.verify(m[1],process.env.JWT_SECRET)}catch(e){return res.status(401).json({error:'Your session has ended. Please log in again.'})}
    const u=await current(t.id);
    if(!u||u.status!=='active')return res.status(401).json({error:'This account is not active.'});
    if(roles&&!roles.includes(u.role))return res.status(403).json({error:'You do not have access to this.'});
    req.user=u;next();
  }catch(e){next(e)}
};
const sign=u=>jwt.sign({id:u.id},process.env.JWT_SECRET,{expiresIn:'7d'});
const pub=u=>({id:u.id,name:u.name,email:u.email,phone:u.phone,district:u.district,role:u.role,plan:u.plan,plan_until:u.plan_until||null,sms_optin:!!u.sms_optin,coop:u.coop_id?{id:u.coop_id,name:u.coop_name}:null});

const r=Router();
r.post('/register',async(req,res)=>{
  const s=await getSettings();if(s.registration_open!=='1')return res.status(403).json({error:'New registrations are closed right now.'});
  const b=req.body||{},name=clean(b.name,120),email=clean(b.email,190).toLowerCase(),pw=String(b.password||'');
  if(name.length<2)return res.status(400).json({error:'Enter your name.'});
  if(!isEmail(email))return res.status(400).json({error:'Enter a valid email.'});
  if(pw.length<8||pw.length>100)return res.status(400).json({error:'The password must have at least 8 characters.'});
  try{
    const phone=b.phone?normalizePhone(b.phone):null,district=districtOf(b.district);
    if(b.phone&&!phone)return res.status(400).json({error:'Enter a valid Rwandan phone number, for example 0788123456.'});
    const optin=b.sms_optin&&phone&&district?1:0;
    const [x]=await pool.query("INSERT INTO users(name,email,password_hash,phone,district,sms_optin) VALUES(?,?,?,?,?,?) RETURNING id",[name,email,await bcrypt.hash(pw,10),phone,district,optin]);
    const u={id:x.insertId,name,email,phone,district,role:'farmer',plan:'free',sms_optin:optin};
    await audit(req,'register',email,u.id);res.status(201).json({token:sign(u),user:pub(u)});
  }catch(e){if(e.code==='23505')return res.status(409).json({error:'This email already has an account. Log in instead.'});throw e}
});
r.post('/login',async(req,res)=>{
  const email=clean(req.body?.email,190).toLowerCase(),pw=String(req.body?.password||'');
  const [[u]]=await pool.query('SELECT u.*,c.name AS coop_name FROM users u LEFT JOIN cooperatives c ON c.id=u.coop_id WHERE u.email=?',[email]);
  if(!u||!(await bcrypt.compare(pw,u.password_hash))){await audit(req,'login_failed',email,u?.id);return res.status(401).json({error:'Wrong email or password.'})}
  if(u.status!=='active')return res.status(403).json({error:'This account has been disabled. Contact AgroScan.'});
  u.plan=effectivePlan(u.plan,u.plan_until);await audit(req,'login',email,u.id);res.json({token:sign(u),user:pub(u)});
});
r.get('/me',requireAuth(),async(req,res)=>res.json({user:pub(req.user)}));
r.patch('/me',requireAuth(),async(req,res)=>{
  const b=req.body||{},name=clean(b.name,120);if(b.name!==undefined&&name.length<2)return res.status(400).json({error:'Enter your name.'});
  const phone=b.phone?normalizePhone(b.phone):null,district=districtOf(b.district);
  if(b.phone&&!phone)return res.status(400).json({error:'Enter a valid Rwandan phone number, for example 0788123456.'});
  const optin=b.sms_optin&&phone&&district?1:0;
  await pool.query('UPDATE users SET name=COALESCE(?,name),phone=?,district=?,sms_optin=? WHERE id=?',[b.name!==undefined?name:null,phone,district,optin,req.user.id]);
  forget(req.user.id);const [[u]]=await pool.query('SELECT u.id,u.name,u.email,u.phone,u.district,u.role,u.plan,u.plan_until,u.sms_optin,u.coop_id,c.name AS coop_name FROM users u LEFT JOIN cooperatives c ON c.id=u.coop_id WHERE u.id=?',[req.user.id]);u.plan=effectivePlan(u.plan,u.plan_until);res.json({user:pub(u)});
});
// a farmer joins a cooperative with its code. The cooperative manager can then see the member's name, phone, district and scan results.
r.post('/join-coop',requireAuth(['farmer']),async(req,res)=>{
  const code=cleanCode(req.body?.code);
  const [[c]]=await pool.query('SELECT id,name FROM cooperatives WHERE code=?',[code]);
  if(!c)return res.status(404).json({error:'This cooperative code is not correct.'});
  await pool.query('UPDATE users SET coop_id=? WHERE id=?',[c.id,req.user.id]);forget(req.user.id);await audit(req,'coop_joined',c.name);res.json({coop:c});
});
r.post('/leave-coop',requireAuth(['farmer']),async(req,res)=>{
  await pool.query('UPDATE users SET coop_id=NULL WHERE id=?',[req.user.id]);forget(req.user.id);await audit(req,'coop_left','');res.json({ok:true});
});
r.post('/password',requireAuth(),async(req,res)=>{
  const {current:c,next:n}=req.body||{};
  const [[u]]=await pool.query('SELECT password_hash FROM users WHERE id=?',[req.user.id]);
  if(!(await bcrypt.compare(String(c||''),u.password_hash)))return res.status(400).json({error:'The current password is wrong.'});
  if(String(n||'').length<8)return res.status(400).json({error:'The new password must have at least 8 characters.'});
  await pool.query('UPDATE users SET password_hash=? WHERE id=?',[await bcrypt.hash(String(n),10),req.user.id]);await audit(req,'password_changed','');res.json({ok:true});
});
export default r;
