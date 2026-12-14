// Pure rules (no database, no network) so they can be tested.

// ---- images: check the real file type from its first bytes, never trust the file name ----
export function imageType(buf){
  if(!buf||buf.length<12)return null;
  if(buf[0]===0xFF&&buf[1]===0xD8&&buf[2]===0xFF)return {mime:'image/jpeg',ext:'jpg'};
  if(buf[0]===0x89&&buf.toString('latin1',1,4)==='PNG')return {mime:'image/png',ext:'png'};
  if(buf.toString('latin1',0,4)==='RIFF'&&buf.toString('latin1',8,12)==='WEBP')return {mime:'image/webp',ext:'webp'};
  return null;
}

// ---- free plan quota ----
export function quota({plan,used,limit}){
  if(plan==='pro')return {allowed:true,left:null};
  const left=Math.max(0,(+limit||0)-used);
  return {allowed:left>0,left};
}

// ---- reading the AI answer ----
const SEV=['mild','moderate','severe'];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();

// text from the model -> object (the model is asked for JSON only, but may add words around it)
export function extractJson(text){
  const s=String(text||'');
  const a=s.indexOf('{'),b=s.lastIndexOf('}');
  if(a<0||b<=a)return null;
  try{return JSON.parse(s.slice(a,b+1))}catch(e){return null}
}
// match an AI disease name to a disease of our knowledge base
export function matchDisease(name,list){
  const n=norm(name);if(!n)return null;
  let hit=list.find(d=>norm(d.name)===n)||list.find(d=>d.scientific&&norm(d.scientific)===n);
  if(hit)return hit;
  return list.find(d=>{const x=norm(d.name);return x.length>4&&(n.includes(x)||x.includes(n))})||null;
}
// Turns the model answer into a safe, checked result. Anything unclear goes to a human expert.
export function interpret(text,diseases){
  const j=extractJson(text);
  if(!j||typeof j!=='object')return {ok:false,error:'The AI answer could not be read.'};
  const quality=j.image_quality==='poor'?'poor':'good';
  if(j.is_plant===false)return {ok:true,kind:'not_plant',label:'Not a crop plant',confidence:0,severity:null,needsExpert:false,diseaseId:null,alts:[],note:String(j.note||'').slice(0,600),quality};
  const arr=(Array.isArray(j.diagnoses)?j.diagnoses:[]).map(x=>({name:String(x?.disease||'').slice(0,150),confidence:clamp(+x?.confidence||0,0,1),severity:SEV.includes(x?.severity)?x.severity:null,why:String(x?.reasoning||'').slice(0,400)}))
    .filter(x=>x.name).sort((a,b)=>b.confidence-a.confidence).slice(0,3);
  const note=String(j.note||'').slice(0,600);
  if(j.healthy===true&&(!arr.length||arr[0].confidence<0.5)){
    return {ok:true,kind:'healthy',label:'Healthy',confidence:clamp(+j.healthy_confidence||0.7,0,1),severity:null,needsExpert:quality==='poor',diseaseId:null,alts:[],note,quality};
  }
  if(!arr.length)return {ok:true,kind:'unknown',label:'Unclear',confidence:0,severity:null,needsExpert:true,diseaseId:null,alts:[],note,quality};
  const top=arr[0],d=matchDisease(top.name,diseases);
  const alts=arr.slice(1).map(x=>({name:matchDisease(x.name,diseases)?.name||x.name,confidence:x.confidence}));
  return {ok:true,kind:'disease',label:d?d.name:top.name,confidence:top.confidence,severity:top.severity,
    needsExpert:!d||top.confidence<0.6||quality==='poor',diseaseId:d?d.id:null,alts,note:note||top.why,quality};
}

// ---- text helpers ----
export const clean=(v,n)=>String(v??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').trim().slice(0,n);
export const isEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)&&e.length<=190;
export const page=(p,size=20)=>{const n=Math.max(1,parseInt(p)||1);return {page:n,limit:size,offset:(n-1)*size}};
export const list=v=>{if(Array.isArray(v))return v.map(x=>clean(x,400)).filter(Boolean).slice(0,30);return []};
export const parseList=s=>{try{const a=JSON.parse(s);return Array.isArray(a)?a:[]}catch(e){return []}};

// ---- phones (Rwanda): 07XXXXXXXX or 2507XXXXXXXX or +2507XXXXXXXX -> +2507XXXXXXXX ----
export function normalizePhone(v){
  const d=String(v||'').replace(/[\s\-().]/g,'');
  let m=/^(?:\+?250|0)?(7[2389]\d{7})$/.exec(d);
  return m?'+250'+m[1]:null;
}
// ---- plan: Pro lapses after plan_until (a date). Pro without a date stays Pro until an admin changes it. ----
export function effectivePlan(plan,until,today=new Date()){
  if(plan!=='pro')return 'free';
  if(!until)return 'pro';
  const u=new Date(until);u.setHours(23,59,59,999);
  return u>=today?'pro':'free';
}
// extend Pro: from today, or from the current end if still active
export function extendUntil(until,days,today=new Date()){
  const base=until&&new Date(until)>=new Date(today.toISOString().slice(0,10))?new Date(until):new Date(today.toISOString().slice(0,10));
  base.setDate(base.getDate()+days);return base.toISOString().slice(0,10);
}
// ---- outbreak rule: enough high-risk detections of one disease in one district in 7 days ----
export const isOutbreak=({count,risk,threshold})=>risk==='high'?count>=threshold:count>=threshold*2;

// ---- cooperatives ----
// join code: 8 characters without look-alikes (no 0/O, 1/I/L)
export function genCode(rand=n=>Math.floor(Math.random()*n)){const a='ABCDEFGHJKMNPQRSTUVWXYZ23456789';return Array.from({length:8},()=>a[rand(a.length)]).join('')}
export const cleanCode=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);
// "2026-12" -> {start:'2026-12-01',end:'2027-01-01'} or null
export function monthRange(m){
  const x=/^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(m||''));if(!x)return null;
  const y=+x[1],mo=+x[2],ny=mo===12?y+1:y,nm=mo===12?1:mo+1,p=n=>String(n).padStart(2,'0');
  return {start:`${y}-${p(mo)}-01`,end:`${ny}-${p(nm)}-01`};
}
// spreadsheets run text that starts with = + - @ as a formula: prefix such cells with a quote
export function csvCell(v){
  let s=v===null||v===undefined?'':String(v);
  if(/^[=+\-@\t\r]/.test(s))s="'"+s;
  return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
}
