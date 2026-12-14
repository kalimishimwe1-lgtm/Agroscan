// SMS through Africa's Talking (common in Rwanda). Needs AT_USERNAME and AT_API_KEY. Without them nothing is sent.
import {normalizePhone} from './rules.js';
export const smsEnabled=()=>!!(process.env.AT_USERNAME&&process.env.AT_API_KEY);
export async function sendSms(phones,message){
  const to=[...new Set(phones.map(normalizePhone).filter(Boolean))];
  if(!smsEnabled()||!to.length)return 0;
  let sent=0;
  for(let i=0;i<to.length;i+=100){ // batches of 100
    const body=new URLSearchParams({username:process.env.AT_USERNAME,to:to.slice(i,i+100).join(','),message:message.slice(0,300)});
    if(process.env.AT_SENDER)body.set('from',process.env.AT_SENDER);
    try{
      const base=process.env.AT_USERNAME==='sandbox'?'https://api.sandbox.africastalking.com':'https://api.africastalking.com';
      const r=await fetch(base+'/version1/messaging',{method:'POST',headers:{apiKey:process.env.AT_API_KEY,Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body});
      if(r.ok){const j=await r.json().catch(()=>({}));sent+=(j.SMSMessageData?.Recipients||[]).filter(x=>/success/i.test(x.status)).length||0}
      else console.error('SMS error',r.status);
    }catch(e){console.error('SMS failed',e.message)}
  }
  return sent;
}
