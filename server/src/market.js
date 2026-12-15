import {Router} from 'express';
import {pool,audit} from './db.js';
import {requireAuth} from './auth.js';
import {clean,page} from './rules.js';
import {districtOf} from './districts.js';
const r=Router();
r.use(requireAuth());
const like=q=>'%'+String(q).replace(/[%_\\]/g,'').slice(0,60)+'%';
const SEL=`SELECT l.id,l.user_id,l.crop_id,l.product,l.quantity_kg,l.price_per_kg,l.district,l.description,l.status,l.created_at,c.name AS crop,c.emoji,u.name AS seller FROM listings l JOIN crops c ON c.id=l.crop_id JOIN users u ON u.id=l.user_id`;
const out=(l,me)=>({...l,mine:l.user_id===me,user_id:undefined});
r.get('/',async(req,res)=>{
  const w=["l.status='active'"],p=[];
  if(+req.query.crop_id){w.push('l.crop_id=?');p.push(+req.query.crop_id)}
  const d=districtOf(req.query.district);if(d){w.push('l.district=?');p.push(d)}
  if(req.query.q){w.push('l.product ILIKE ?');p.push(like(req.query.q))}
  const pg=page(req.query.page,12);
  const [[t]]=await pool.query(`SELECT COUNT(*) n FROM listings l WHERE ${w.join(' AND ')}`,p);
  const [rows]=await pool.query(`${SEL} WHERE ${w.join(' AND ')} ORDER BY l.id DESC LIMIT ? OFFSET ?`,[...p,pg.limit,pg.offset]);
  res.json({rows:rows.map(l=>out(l,req.user.id)),total:t.n,page:pg.page,size:pg.limit});
});
r.get('/mine',async(req,res)=>{const [rows]=await pool.query(`${SEL} WHERE l.user_id=? AND l.status<>'removed' ORDER BY l.id DESC LIMIT 100`,[req.user.id]);res.json({rows:rows.map(l=>out(l,req.user.id))})});
function body(b){
  const product=clean(b.product,100),kg=Math.round(+b.quantity_kg),price=Math.round(+b.price_per_kg),district=districtOf(b.district);
  if(product.length<2)return {error:'Write what you are selling.'};
  if(!(kg>=1&&kg<=1000000))return {error:'Enter the quantity in kg.'};
  if(!(price>=1&&price<=1000000))return {error:'Enter the price per kg in RWF.'};
  if(!district)return {error:'Choose the district.'};
  return {v:{product,kg,price,district,description:clean(b.description,500)||null,crop_id:+b.crop_id}};
}
r.post('/',async(req,res)=>{
  if(req.user.role!=='farmer')return res.status(403).json({error:'Only members can sell.'});
  if(!req.user.phone)return res.status(400).json({error:'Add your phone number in your profile first, so buyers can call you.'});
  const x=body(req.body||{});if(x.error)return res.status(400).json({error:x.error});
  const [[c]]=await pool.query('SELECT id FROM crops WHERE id=?',[x.v.crop_id]);if(!c)return res.status(400).json({error:'Choose the crop.'});
  const [[{n}]]=await pool.query("SELECT COUNT(*) n FROM listings WHERE user_id=? AND status='active'",[req.user.id]);
  if(n>=10)return res.status(400).json({error:'You can have at most 10 active listings. Mark some as sold first.'});
  const [i]=await pool.query('INSERT INTO listings(user_id,crop_id,product,quantity_kg,price_per_kg,district,description) VALUES(?,?,?,?,?,?,?) RETURNING id',[req.user.id,c.id,x.v.product,x.v.kg,x.v.price,x.v.district,x.v.description]);
  await audit(req,'listing_created','listing '+i.insertId);res.status(201).json({id:i.insertId});
});
r.patch('/:id',async(req,res)=>{
  const [[l]]=await pool.query("SELECT id FROM listings WHERE id=? AND user_id=? AND status<>'removed'",[+req.params.id,req.user.id]);
  if(!l)return res.status(404).json({error:'Listing not found.'});
  if(['active','sold'].includes(req.body?.status)){await pool.query('UPDATE listings SET status=? WHERE id=?',[req.body.status,l.id]);return res.json({ok:true})}
  const x=body(req.body||{});if(x.error)return res.status(400).json({error:x.error});
  await pool.query('UPDATE listings SET crop_id=?,product=?,quantity_kg=?,price_per_kg=?,district=?,description=? WHERE id=?',[x.v.crop_id,x.v.product,x.v.kg,x.v.price,x.v.district,x.v.description,l.id]);res.json({ok:true});
});
r.delete('/:id',async(req,res)=>{await pool.query("UPDATE listings SET status='removed' WHERE id=? AND user_id=?",[+req.params.id,req.user.id]);res.json({ok:true})});
// the seller's phone is shown only to signed-in members who ask for it, and each request is logged
r.get('/:id/contact',async(req,res)=>{
  const [[l]]=await pool.query("SELECT l.id,u.name,u.phone FROM listings l JOIN users u ON u.id=l.user_id WHERE l.id=? AND l.status='active'",[+req.params.id]);
  if(!l)return res.status(404).json({error:'Listing not found.'});
  await audit(req,'contact_revealed','listing '+l.id);res.json({name:l.name,phone:l.phone});
});
export default r;
