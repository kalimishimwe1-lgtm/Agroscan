// Sends the photo to a vision model and returns a checked result (see rules.interpret).
// Treatments always come from our own knowledge base, never from the model.
import fs from 'node:fs/promises';
import {interpret} from './rules.js';

export const enabled=()=>!!process.env.ANTHROPIC_API_KEY;
const LANG={rw:'Kinyarwanda',en:'English',fr:'French'};

export async function analyze({file,mime,crop,notes,lang,diseases}){
  const img=(await fs.readFile(file)).toString('base64');
  const names=diseases.map(d=>`- ${d.name}${d.scientific?` (${d.scientific})`:''}`).join('\n');
  const system=`You help smallholder farmers in Rwanda check crop photos. You are careful and honest: if the photo is unclear, say so and lower your confidence.
The farmer says the crop is: ${crop}. Known diseases for this crop in our database:
${names}
Reply with ONE JSON object only, no other text:
{"is_plant":true|false,"healthy":true|false,"healthy_confidence":0-1,"image_quality":"good"|"poor","diagnoses":[{"disease":"name from the list when it fits, else your best name","confidence":0-1,"severity":"mild"|"moderate"|"severe","reasoning":"one short sentence about what you see"}],"note":"1-2 short sentences of advice about the photo or next step, in ${LANG[lang]||'English'}"}
Give at most 3 diagnoses, most likely first. Never invent products or doses.`;
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),60000);
  try{
    const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:ctl.signal,
      headers:{'content-type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},
      body:JSON.stringify({model:process.env.ANTHROPIC_MODEL||'claude-sonnet-5-5',max_tokens:900,system,
        messages:[{role:'user',content:[{type:'image',source:{type:'base64',media_type:mime,data:img}},{type:'text',text:'Farmer notes: '+(notes||'none')+'\nAnalyze this crop photo.'}]}]})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok)return {ok:false,error:'The analysis service returned an error ('+r.status+').'};
    const text=(j.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('\n');
    return interpret(text,diseases);
  }catch(e){return {ok:false,error:e.name==='AbortError'?'The analysis took too long.':'Could not reach the analysis service.'}}
  finally{clearTimeout(t)}
}
