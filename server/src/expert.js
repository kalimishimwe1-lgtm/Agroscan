import {Router} from 'express';
import {pool,audit} from './db.js';
import {requireAuth} from './auth.js';
import {clean} from './rules.js';
import {shape} from './scans.js';
import {checkOutbreak} from './outbreak.js';
const r=Router();
const BASE='SELECT s.*,c.name AS crop,c.emoji,u.name AS user_name,u.phone AS user_phone,u.district AS user_district FROM scans s JOIN crops c ON c.id=s.crop_id JOIN users u ON u.id=s.user_id';
r.use(requireAuth(['expert','admin']));
// scans that wait for a person: no AI result, low confidence, or the farmer asked for a review
r.get('/queue',async(req,res)=>{
  const [rows]=await pool.query(BASE+" WHERE s.needs_expert=1 AND s.status IN ('queued','completed') AND (s.source IS NULL OR s.source='ai') ORDER BY s.review_requested DESC,s.id ASC LIMIT 100");
  res.json({rows:await Promise.all(rows.map(shape))});
});
r.get('/done',async(req,res)=>{
  const [rows]=await pool.query(BASE+" WHERE s.source='expert' AND s.expert_id=? ORDER BY s.id DESC LIMIT 50",[req.user.id]);
  res.json({rows:await Promise.all(rows.map(shape))});
});
r.post('/scans/:id/review',async(req,res)=>{
  const b=req.body||{},[[s]]=await pool.query('SELECT id,crop_id FROM scans WHERE id=?',[+req.params.id]);
  if(!s)return res.status(404).json({error:'Scan not found.'});
  let label,diseaseId=null,sev=['mild','moderate','severe'].includes(b.severity)?b.severity:null;
  if(b.result==='healthy'){label='Healthy';sev=null}
  else if(+b.disease_id){const [[d]]=await pool.query('SELECT id,name FROM diseases WHERE id=? AND crop_id=?',[+b.disease_id,s.crop_id]);if(!d)return res.status(400).json({error:'Choose a disease of this crop.'});label=d.name;diseaseId=d.id}
  else if(clean(b.other,150)){label=clean(b.other,150)}
  else return res.status(400).json({error:'Choose healthy, a disease, or write what you see.'});
  await pool.query("UPDATE scans SET status='completed',source='expert',disease_id=?,label=?,severity=?,confidence=NULL,needs_expert=0,note=?,expert_id=?,completed_at=NOW(),error=NULL WHERE id=?",[diseaseId,label,sev,clean(b.note,800)||null,req.user.id,s.id]);
  await audit(req,'scan_reviewed','scan '+s.id+' '+label);
  if(diseaseId){const [[x]]=await pool.query('SELECT district FROM scans WHERE id=?',[s.id]);checkOutbreak(x.district,diseaseId).catch(e=>console.error('outbreak',e.message))}
  res.json({ok:true});
});
export default r;
