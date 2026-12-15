import {Router} from 'express';
import crypto from 'node:crypto';
import {pool,audit} from './db.js';
import {requireAuth,forget} from './auth.js';
import {getSettings} from './settings.js';
import {normalizePhone,extendUntil} from './rules.js';

// ---- MTN Mobile Money (Collections API "requestToPay") ----
// Needs MOMO_SUBSCRIPTION_KEY, MOMO_API_USER, MOMO_API_KEY. Sandbox: MOMO_BASE=https://sandbox.momodeveloper.mtn.com, MOMO_ENV=sandbox, MOMO_CURRENCY=EUR.
// Live (Rwanda): use the base URL and target environment MTN gives you when your account is approved.
export const momoOn=()=>!!(process.env.MOMO_SUBSCRIPTION_KEY&&process.env.MOMO_API_USER&&process.env.MOMO_API_KEY);
const BASE=()=>process.env.MOMO_BASE||'https://sandbox.momodeveloper.mtn.com';
let tok={v:'',exp:0};
async function token(){
  if(tok.v&&Date.now()<tok.exp)return tok.v;
  const r=await fetch(BASE()+'/collection/token/',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(process.env.MOMO_API_USER+':'+process.env.MOMO_API_KEY).toString('base64'),'Ocp-Apim-Subscription-Key':process.env.MOMO_SUBSCRIPTION_KEY}});
  if(!r.ok)throw new Error('MoMo token '+r.status);
  const j=await r.json();tok={v:j.access_token,exp:Date.now()+(j.expires_in-60)*1000};return tok.v;
}
const hdr=async()=>({Authorization:'Bearer '+await token(),'X-Target-Environment':process.env.MOMO_ENV||'sandbox','Ocp-Apim-Subscription-Key':process.env.MOMO_SUBSCRIPTION_KEY});
async function momoRequest(p){
  const r=await fetch(BASE()+'/collection/v1_0/requesttopay',{method:'POST',headers:{...await hdr(),'X-Reference-Id':p.reference,'Content-Type':'application/json'},
    body:JSON.stringify({amount:String(p.amount),currency:p.currency,externalId:String(p.id),payer:{partyIdType:'MSISDN',partyId:p.phone.replace('+','')},payerMessage:'AgroScan Pro',payeeNote:'AgroScan Pro subscription'})});
  if(r.status!==202)throw new Error('MoMo request '+r.status);
}
async function momoStatus(reference){
  const r=await fetch(BASE()+'/collection/v1_0/requesttopay/'+reference,{headers:await hdr()});
  if(!r.ok)throw new Error('MoMo status '+r.status);
  return (await r.json()).status; // SUCCESSFUL | PENDING | FAILED
}

// pending -> paid exactly once, then extend Pro
export async function grant(paymentId){
  const [x]=await pool.query("UPDATE payments SET status='paid',paid_at=NOW() WHERE id=? AND status='pending'",[paymentId]);
  if(!x.affectedRows)return false;
  const [[p]]=await pool.query('SELECT user_id,plan_days FROM payments WHERE id=?',[paymentId]);
  const [[u]]=await pool.query('SELECT plan_until FROM users WHERE id=?',[p.user_id]);
  await pool.query("UPDATE users SET plan='pro',plan_until=? WHERE id=?",[extendUntil(u.plan_until,p.plan_days),p.user_id]);
  forget(p.user_id);return true;
}
// shown when the admin has not written their own text in Settings
const payText=(s)=>(s.manual_pay_text||`Send ${(+s.pro_price_rwf).toLocaleString('en-US')} RWF by Mobile Money to:\n0791 252 294 or 0734 144 458\nName: Ingabire Francine\nIn the message write your AgroScan email and the reference below.`);
const r=Router();
r.use(requireAuth(['farmer']));
r.get('/plan',async(req,res)=>{
  const s=await getSettings();
  res.json({price:+s.pro_price_rwf,days:+s.pro_days,currency:process.env.MOMO_CURRENCY||'RWF',provider:momoOn()?'mtn_momo':'manual',manual_text:payText(s),free_scans:+s.free_scans_per_month});
});
r.post('/checkout',async(req,res)=>{
  const s=await getSettings(),phone=normalizePhone(req.body?.phone);
  const amount=Math.round(+s.pro_price_rwf),days=Math.round(+s.pro_days);
  if(!(amount>0&&days>0))return res.status(400).json({error:'Pro is not for sale right now.'});
  const provider=momoOn()?'mtn_momo':'manual';
  if(provider==='mtn_momo'&&!phone)return res.status(400).json({error:'Enter the MTN number to pay with, for example 0788123456.'});
  const reference=crypto.randomUUID();
  const [x]=await pool.query('INSERT INTO payments(user_id,provider,reference,phone,amount,currency,plan_days) VALUES(?,?,?,?,?,?,?) RETURNING id',[req.user.id,provider,reference,phone,amount,process.env.MOMO_CURRENCY||'RWF',days]);
  const p={id:x.insertId,reference,phone,amount,currency:process.env.MOMO_CURRENCY||'RWF'};
  if(provider==='mtn_momo'){
    try{await momoRequest(p)}catch(e){await pool.query("UPDATE payments SET status='failed',error=? WHERE id=?",[e.message.slice(0,190),p.id]);console.error('momo',e.message);return res.status(502).json({error:'Could not start the payment. Try again in a minute.'})}
  }
  await audit(req,'payment_started',provider+' '+amount);
  res.status(201).json({id:p.id,status:'pending',provider,reference,amount,manual_text:provider==='manual'?payText(s):undefined});
});
r.get('/',async(req,res)=>{const [rows]=await pool.query('SELECT id,provider,amount,currency,plan_days,status,created_at,paid_at FROM payments WHERE user_id=? ORDER BY id DESC LIMIT 20',[req.user.id]);res.json({rows})});
r.get('/:id',async(req,res)=>{
  const [[p]]=await pool.query('SELECT * FROM payments WHERE id=? AND user_id=?',[+req.params.id,req.user.id]);
  if(!p)return res.status(404).json({error:'Payment not found.'});
  if(p.status==='pending'&&p.provider==='mtn_momo'){
    try{const st=await momoStatus(p.reference);
      if(st==='SUCCESSFUL'){await grant(p.id);p.status='paid'}
      else if(st==='FAILED'){await pool.query("UPDATE payments SET status='failed',error='Payment was declined or cancelled' WHERE id=? AND status='pending'",[p.id]);p.status='failed'}
    }catch(e){console.error('momo status',e.message)}
  }
  res.json({id:p.id,status:p.status,provider:p.provider,amount:p.amount});
});
export default r;
