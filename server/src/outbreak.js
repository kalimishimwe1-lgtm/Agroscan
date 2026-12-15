import {pool} from './db.js';
import {getSettings} from './settings.js';
import {isOutbreak} from './rules.js';
import {sendSms} from './sms.js';

// called after a disease result is confirmed: raises an alert when enough cases appear in one district
export async function checkOutbreak(district,diseaseId){
  if(!district||!diseaseId)return;
  const s=await getSettings(),threshold=Math.max(1,+s.outbreak_threshold||5);
  const [[d]]=await pool.query('SELECT name,risk FROM diseases WHERE id=?',[diseaseId]);if(!d)return;
  const [[{n}]]=await pool.query("SELECT COUNT(*) n FROM scans WHERE district=? AND disease_id=? AND status='completed' AND needs_expert=0 AND completed_at>=NOW()-INTERVAL '7 days'",[district,diseaseId]);
  if(!isOutbreak({count:n,risk:d.risk,threshold}))return;
  const [[old]]=await pool.query("SELECT id FROM alerts WHERE district=? AND disease_id=? AND auto=1 AND created_at>=NOW()-INTERVAL '7 days'",[district,diseaseId]);
  if(old)return; // one automatic alert per disease and district per week
  const title=`${d.name} reported in ${district}`,message=`${n} cases of ${d.name} were found near you in the last 7 days. Check your crop and see AgroScan for what to do.`;
  const [x]=await pool.query('INSERT INTO alerts(district,disease_id,title,message,count,auto) VALUES(?,?,?,?,?,1) RETURNING id',[district,diseaseId,title,message,n]);
  await notifyDistrict(x.insertId,district,`AgroScan: ${title}. ${message}`);
}
export async function notifyDistrict(alertId,district,text){
  const [u]=await pool.query("SELECT phone FROM users WHERE district=? AND sms_optin=1 AND phone IS NOT NULL AND status='active' AND role='farmer'",[district]);
  const sent=await sendSms(u.map(x=>x.phone),text);
  await pool.query('UPDATE alerts SET sms_sent=? WHERE id=?',[sent,alertId]);return sent;
}
