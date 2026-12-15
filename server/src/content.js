import {Router} from 'express';
import {pool} from './db.js';
import {clean,isEmail,parseList} from './rules.js';
const r=Router();
r.get('/crops',async(req,res)=>{const [rows]=await pool.query('SELECT id,slug,name,name_rw,emoji FROM crops ORDER BY name');res.json({crops:rows})});
r.get('/diseases',async(req,res)=>{
  const w=[],p=[];
  if(+req.query.crop_id){w.push('d.crop_id=?');p.push(+req.query.crop_id)}
  if(req.query.q){w.push('(d.name ILIKE ? OR d.scientific ILIKE ?)');const l='%'+String(req.query.q).replace(/[%_\\]/g,'').slice(0,60)+'%';p.push(l,l)}
  const [rows]=await pool.query(`SELECT d.id,d.name,d.scientific,d.risk,d.description,d.symptoms,d.treatment,d.prevention,c.name AS crop,c.emoji FROM diseases d JOIN crops c ON c.id=d.crop_id ${w.length?'WHERE '+w.join(' AND '):''} ORDER BY c.name,d.name`,p);
  res.json({diseases:rows.map(d=>({...d,symptoms:parseList(d.symptoms),treatment:parseList(d.treatment),prevention:parseList(d.prevention)}))});
});
r.post('/contact',async(req,res)=>{
  const b=req.body||{},name=clean(b.name,120),email=clean(b.email,190),subject=clean(b.subject,200),message=clean(b.message,3000);
  if(name.length<2||!isEmail(email)||message.length<5)return res.status(400).json({error:'Please fill your name, a valid email and your message.'});
  await pool.query('INSERT INTO contact_messages(name,email,subject,message) VALUES(?,?,?,?)',[name,email,subject||'(no subject)',message]);
  res.status(201).json({ok:true});
});
export default r;
