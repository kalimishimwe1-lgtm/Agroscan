import {Router} from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import {pool,audit} from './db.js';
import {requireAuth} from './auth.js';
import {getSettings} from './settings.js';
import {analyze,enabled} from './analyzer.js';
import {imageType,quota,clean,page,parseList} from './rules.js';
import {checkOutbreak} from './outbreak.js';
import {saveImage,readImage,deleteImage} from './storage.js';

const up=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,files:1}});
const r=Router();

async function run(id,lang){
  const [[s]]=await pool.query('SELECT s.*,c.name AS crop FROM scans s JOIN crops c ON c.id=s.crop_id WHERE s.id=?',[id]);
  if(!s)return;
  try{
    const [dis]=await pool.query('SELECT id,name,scientific FROM diseases WHERE crop_id=?',[s.crop_id]);
    const image=await readImage(s.image_file);
    const x=await analyze({image,mime:s.mime,crop:s.crop,notes:s.notes,lang,diseases:dis});
    if(!x.ok){await pool.query("UPDATE scans SET status='queued',needs_expert=1,error=? WHERE id=?",[x.error.slice(0,250),id]);return}
    await pool.query("UPDATE scans SET status='completed',source='ai',disease_id=?,label=?,confidence=?,severity=?,needs_expert=?,note=?,alts=?,completed_at=NOW(),error=NULL WHERE id=?",
      [x.diseaseId,x.label,x.confidence,x.severity,x.needsExpert?1:0,x.note||null,JSON.stringify(x.alts),id]);
    if(x.diseaseId&&!x.needsExpert)checkOutbreak(s.district,x.diseaseId).catch(e=>console.error('outbreak',e.message));
  }catch(e){console.error('scan',id,e.message);await pool.query("UPDATE scans SET status='queued',needs_expert=1,error='Analysis failed.' WHERE id=?",[id]).catch(()=>{})}
}
export const shape=async s=>{
  let d=null;if(s.disease_id){[[d]]=await pool.query('SELECT id,name,scientific,risk,description,symptoms,treatment,prevention FROM diseases WHERE id=?',[s.disease_id]);
    if(d)d={...d,symptoms:parseList(d.symptoms),treatment:parseList(d.treatment),prevention:parseList(d.prevention)}}
  return {id:s.id,crop_id:s.crop_id,crop:s.crop,crop_emoji:s.emoji,notes:s.notes,status:s.status,source:s.source,label:s.label,confidence:s.confidence,severity:s.severity,needs_expert:!!s.needs_expert,
    review_requested:!!s.review_requested,note:s.note,alts:parseList(s.alts),error:s.error,created_at:s.created_at,completed_at:s.completed_at,disease:d,user:s.user_name?{name:s.user_name,phone:s.user_phone,district:s.user_district}:undefined};
};
const BASE='SELECT s.*,c.name AS crop,c.emoji FROM scans s JOIN crops c ON c.id=s.crop_id';

r.post('/',requireAuth(['farmer']),up.single('image'),async(req,res)=>{
  const t=imageType(req.file?.buffer);
  if(!t)return res.status(400).json({error:'Please send a photo (JPG, PNG or WebP, up to 8 MB).'});
  const [[crop]]=await pool.query('SELECT id FROM crops WHERE id=?',[+req.body.crop_id]);
  if(!crop)return res.status(400).json({error:'Choose the crop first.'});
  const s=await getSettings();
  const [[{n}]]=await pool.query("SELECT COUNT(*) n FROM scans WHERE user_id=? AND created_at>=date_trunc('month',CURRENT_TIMESTAMP)",[req.user.id]);
  const q=quota({plan:req.user.plan,used:n,limit:s.free_scans_per_month});
  if(!q.allowed)return res.status(402).json({error:`You have used your ${s.free_scans_per_month} free scans this month. Upgrade to AgroScan Pro or wait until next month.`,quota:true});
  const file=crypto.randomBytes(12).toString('hex')+'.'+t.ext;
  await saveImage(file,req.file.buffer,t.mime);
  const ai=enabled();
  let x;
  try{
    [x]=await pool.query('INSERT INTO scans(user_id,crop_id,image_file,mime,notes,district,status,needs_expert) VALUES(?,?,?,?,?,?,?,?) RETURNING id',[req.user.id,crop.id,file,t.mime,clean(req.body.notes,500)||null,req.user.district||null,ai?'analyzing':'queued',ai?0:1]);
  }catch(e){
    try{await deleteImage(file)}catch(cleanupError){console.error('Could not clean up an unlinked scan image:',cleanupError.message)}
    throw e;
  }
  await audit(req,'scan_created','scan '+x.insertId);
  if(ai)run(x.insertId,['rw','en','fr'].includes(req.body.lang)?req.body.lang:'en'); // runs in the background; the app polls
  res.status(201).json({id:x.insertId,status:ai?'analyzing':'queued'});
});
r.get('/',requireAuth(),async(req,res)=>{
  const pg=page(req.query.page,12);
  const [[t]]=await pool.query('SELECT COUNT(*) n FROM scans WHERE user_id=?',[req.user.id]);
  const [rows]=await pool.query(BASE+' WHERE s.user_id=? ORDER BY s.id DESC LIMIT ? OFFSET ?',[req.user.id,pg.limit,pg.offset]);
  const s=await getSettings();
  const [[{n}]]=await pool.query("SELECT COUNT(*) n FROM scans WHERE user_id=? AND created_at>=date_trunc('month',CURRENT_TIMESTAMP)",[req.user.id]);
  res.json({rows:await Promise.all(rows.map(shape)),total:t.n,page:pg.page,size:pg.limit,usage:{used:n,limit:req.user.plan==='pro'?null:+s.free_scans_per_month,plan:req.user.plan}});
});
// a user sees own scans; experts and admins see any
async function find(req,res){
  const [[s]]=await pool.query(BASE.replace('SELECT s.*,','SELECT s.*,u.coop_id AS user_coop,u.name AS user_name,u.phone AS user_phone,u.district AS user_district,')+' JOIN users u ON u.id=s.user_id WHERE s.id=?',[+req.params.id]);
  const ok=s&&(s.user_id===req.user.id||['expert','admin'].includes(req.user.role)||(req.user.role==='manager'&&req.user.coop_id&&s.user_coop===req.user.coop_id));
  if(!ok){res.status(404).json({error:'Scan not found.'});return null}
  return s;
}
r.get('/:id',requireAuth(),async(req,res)=>{const s=await find(req,res);if(s)res.json({scan:await shape(s)})});
r.get('/:id/image',requireAuth(),async(req,res)=>{
  const s=await find(req,res);if(!s)return;
  res.set({'Content-Type':s.mime,'Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'});
  res.send(await readImage(s.image_file));
});
r.post('/:id/request-review',requireAuth(),async(req,res)=>{
  const [x]=await pool.query("UPDATE scans SET needs_expert=1,review_requested=1 WHERE id=? AND user_id=? AND status IN ('completed','queued')",[+req.params.id,req.user.id]);
  if(!x.affectedRows)return res.status(404).json({error:'Scan not found.'});await audit(req,'review_requested','scan '+req.params.id);res.json({ok:true});
});
r.delete('/:id',requireAuth(),async(req,res)=>{
  const [[s]]=await pool.query('SELECT image_file FROM scans WHERE id=? AND user_id=?',[+req.params.id,req.user.id]);
  if(!s)return res.status(404).json({error:'Scan not found.'});
  await pool.query('DELETE FROM scans WHERE id=?',[+req.params.id]);await deleteImage(s.image_file);res.json({ok:true});
});
export default r;
