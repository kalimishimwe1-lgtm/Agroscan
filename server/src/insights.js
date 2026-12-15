import {Router} from 'express';
import {pool} from './db.js';
import {requireAuth} from './auth.js';
import {DISTRICTS} from './districts.js';
const r=Router();
// confirmed disease cases per district (counts only, no personal data)
r.get('/outbreaks',requireAuth(),async(req,res)=>{
  const days=[7,30,90].includes(+req.query.days)?+req.query.days:30;
  const [rows]=await pool.query(`SELECT s.district,s.label,d.risk,COUNT(*) n FROM scans s LEFT JOIN diseases d ON d.id=s.disease_id
    WHERE s.status='completed' AND s.disease_id IS NOT NULL AND s.needs_expert=0 AND s.district IS NOT NULL AND s.completed_at>=NOW()-INTERVAL '${days} days' GROUP BY s.district,s.label,d.risk`);
  const by={};
  for(const x of rows){const o=by[x.district]??={district:x.district,cases:0,high:0,top:[]};o.cases+=x.n;if(x.risk==='high')o.high+=x.n;o.top.push({label:x.label,n:x.n})}
  const list=Object.entries(DISTRICTS).map(([name,[lat,lon]])=>({district:name,lat,lon,cases:0,high:0,top:[],...(by[name]||{})}));
  for(const o of list)o.top=o.top.sort((a,b)=>b.n-a.n).slice(0,3);
  res.json({days,districts:list});
});
r.get('/alerts',requireAuth(),async(req,res)=>{
  const d=req.user.district;
  const [rows]=await pool.query(`SELECT id,district,title,message,count,created_at FROM alerts WHERE created_at>=NOW()-INTERVAL '30 days' ${d?'AND district=?':''} ORDER BY id DESC LIMIT 10`,d?[d]:[]);
  res.json({rows});
});
export default r;
