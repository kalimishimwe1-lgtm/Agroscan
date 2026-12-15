import {Router} from 'express';
import {pool,audit} from './db.js';
import {requireAuth,forget} from './auth.js';
import {genCode,monthRange,csvCell,page} from './rules.js';
// Cooperative manager: sees only the members of their own cooperative.
const r=Router();
r.use(requireAuth(['manager']));
r.use((req,res,next)=>req.user.coop_id?next():res.status(403).json({error:'Your account is not linked to a cooperative yet. Ask the AgroScan administrator.'}));
const days=q=>[7,30,90].includes(+q)?+q:30;
const RECENT="s.status='completed' AND s.label IS NOT NULL";

r.get('/summary',async(req,res)=>{
  const c=req.user.coop_id,d=days(req.query.days);
  const [[coop]]=await pool.query('SELECT id,name,district,code FROM cooperatives WHERE id=?',[c]);
  const [[m]]=await pool.query("SELECT COUNT(*) members FROM users WHERE coop_id=? AND role='farmer' AND status='active'",[c]);
  const [[s]]=await pool.query(`SELECT COUNT(*) scans,
    COUNT(*) FILTER(WHERE s.status IN('queued','analyzing') OR (s.needs_expert=1 AND s.source IS NULL)) waiting,
    COUNT(*) FILTER(WHERE s.label='Healthy') healthy,COUNT(*) FILTER(WHERE s.disease_id IS NOT NULL AND s.needs_expert=0) cases,
    COUNT(*) FILTER(WHERE s.disease_id IS NOT NULL AND s.needs_expert=0 AND dz.risk='high') high_cases,COUNT(DISTINCT s.user_id) active_members
    FROM scans s JOIN users u ON u.id=s.user_id LEFT JOIN diseases dz ON dz.id=s.disease_id WHERE u.coop_id=? AND s.created_at>=NOW()-INTERVAL '${d} days'`,[c]);
  const [top]=await pool.query(`SELECT s.label,dz.risk,COUNT(*) n FROM scans s JOIN users u ON u.id=s.user_id LEFT JOIN diseases dz ON dz.id=s.disease_id
    WHERE u.coop_id=? AND ${RECENT} AND s.disease_id IS NOT NULL AND s.created_at>=NOW()-INTERVAL '${d} days' GROUP BY s.label,dz.risk ORDER BY n DESC LIMIT 8`,[c]);
  const [byCrop]=await pool.query(`SELECT cr.name,COUNT(*) n FROM scans s JOIN users u ON u.id=s.user_id JOIN crops cr ON cr.id=s.crop_id WHERE u.coop_id=? AND s.created_at>=NOW()-INTERVAL '${d} days' GROUP BY cr.id ORDER BY n DESC`,[c]);
  res.json({coop,days:d,members:m.members,scans:{total:s.scans,waiting:+s.waiting||0,healthy:+s.healthy||0,cases:+s.cases||0,high_cases:+s.high_cases||0,active_members:s.active_members},top,byCrop});
});
// each member with the latest scan and a flag when a high-risk disease was confirmed in the last 14 days
r.get('/members',async(req,res)=>{
  const [rows]=await pool.query(`SELECT u.id,u.name,u.phone,u.district,u.created_at,
    (SELECT COUNT(*) FROM scans s WHERE s.user_id=u.id) scans,
    (SELECT MAX(s.created_at) FROM scans s WHERE s.user_id=u.id) last_scan,
    (SELECT s.label FROM scans s WHERE s.user_id=u.id AND s.status='completed' ORDER BY s.id DESC LIMIT 1) last_label,
    (SELECT COUNT(*) FROM scans s JOIN diseases dz ON dz.id=s.disease_id WHERE s.user_id=u.id AND dz.risk='high' AND s.needs_expert=0 AND s.status='completed' AND s.created_at>=NOW()-INTERVAL '14 days') high_recent
    FROM users u WHERE u.coop_id=? AND u.role='farmer' AND u.status='active' ORDER BY high_recent DESC,u.name`,[req.user.coop_id]);
  res.json({rows});
});
r.delete('/members/:id',async(req,res)=>{
  const [x]=await pool.query("UPDATE users SET coop_id=NULL WHERE id=? AND coop_id=? AND role='farmer'",[+req.params.id,req.user.coop_id]);
  if(!x.affectedRows)return res.status(404).json({error:'Member not found.'});forget(+req.params.id);await audit(req,'coop_member_removed','user '+req.params.id);res.json({ok:true});
});
r.get('/scans',async(req,res)=>{
  const pg=page(req.query.page,15);
  const [[t]]=await pool.query('SELECT COUNT(*) n FROM scans s JOIN users u ON u.id=s.user_id WHERE u.coop_id=?',[req.user.coop_id]);
  const [rows]=await pool.query(`SELECT s.id,s.created_at,s.label,s.severity,s.status,s.source,s.needs_expert,cr.name crop,cr.emoji,u.name member FROM scans s JOIN users u ON u.id=s.user_id JOIN crops cr ON cr.id=s.crop_id
    WHERE u.coop_id=? ORDER BY s.id DESC LIMIT ? OFFSET ?`,[req.user.coop_id,pg.limit,pg.offset]);
  res.json({rows,total:t.n,page:pg.page,size:pg.limit});
});
r.post('/code',async(req,res)=>{
  for(let i=0;i<5;i++){
    const code=genCode(n=>Math.floor(Math.random()*n));
    try{await pool.query('UPDATE cooperatives SET code=? WHERE id=?',[code,req.user.coop_id]);await audit(req,'coop_code_changed','');return res.json({code})}
    catch(e){if(e.code!=='23505')throw e}
  }
  res.status(500).json({error:'Try again.'});
});
// monthly report as CSV (opens in Excel)
r.get('/report.csv',async(req,res)=>{
  const mr=monthRange(req.query.month);if(!mr)return res.status(400).json({error:'Use a month like 2026-12.'});
  const [rows]=await pool.query(`SELECT s.created_at,u.name member,u.phone,u.district,cr.name crop,s.label,s.severity,s.source,s.needs_expert,s.note
    FROM scans s JOIN users u ON u.id=s.user_id JOIN crops cr ON cr.id=s.crop_id WHERE u.coop_id=? AND s.created_at>=? AND s.created_at<? ORDER BY s.created_at`,[req.user.coop_id,mr.start,mr.end]);
  const head=['Date','Member','Phone','District','Crop','Result','Severity','Checked by','Needs agronomist','Note'];
  const lines=[head.map(csvCell).join(','),...rows.map(x=>[new Date(x.created_at).toISOString().slice(0,10),x.member,x.phone,x.district,x.crop,x.label||'(waiting)',x.severity,x.source==='expert'?'agronomist':x.source==='ai'?'AI':'',x.needs_expert?'yes':'',x.note].map(csvCell).join(','))];
  await audit(req,'coop_report',req.query.month);
  res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="cooperative-${req.query.month}.csv"`}).send('﻿'+lines.join('\r\n'));
});
export default r;
