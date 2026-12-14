const API=import.meta.env.VITE_API_URL||'/api';
let token='';try{token=localStorage.getItem('agroToken')||''}catch(e){}
export const setToken=t=>{token=t||'';try{t?localStorage.setItem('agroToken',t):localStorage.removeItem('agroToken')}catch(e){}};
export const hasToken=()=>!!token;
const head=extra=>({...(token&&{Authorization:'Bearer '+token}),...extra});
async function go(path,opt){
  let r;try{r=await fetch(API+path,opt)}catch(e){throw Object.assign(new Error('Cannot reach the server. Check your internet and try again.'),{network:true})}
  const isJson=(r.headers.get('content-type')||'').includes('json');
  const j=await r.json().catch(()=>({}));
  if(!r.ok||(!isJson&&r.status!==204)){
    // an HTML or empty answer means the request never reached the AgroScan API (wrong address, API not running, no proxy)
    if(!isJson&&!j.error)throw Object.assign(new Error('The app cannot reach the AgroScan server (API). Start the backend (npm run dev in the server folder) and open the app from npm run dev in the client folder, http://localhost:5173. (status '+(r.status||0)+')'),{status:r.status||0,network:true});
  }
  if(!r.ok){
    if(r.status===401&&token&&!path.startsWith('/auth/login'))window.dispatchEvent(new Event('agro-unauthorized'));
    throw Object.assign(new Error(j.error||(r.status>=500?'Server problem. Please try again.':'Request failed.')),{status:r.status,data:j});
  }
  return j;
}
export const api=(path,{method='GET',body}={})=>go(path,{method,headers:head(body?{'Content-Type':'application/json'}:{}),body:body&&JSON.stringify(body)});
export const upload=(path,form)=>go(path,{method:'POST',headers:head(),body:form});
export async function download(path,filename){
  const r=await fetch(API+path,{headers:head()});
  if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(j.error||'Download failed.')}
  const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
export const imageUrl=async id=>{
  const r=await fetch(`${API}/scans/${id}/image`,{headers:head()});
  if(!r.ok)throw new Error('image');
  return URL.createObjectURL(await r.blob());
};
// shrink a phone photo before upload (faster on slow networks, cheaper to analyze)
export function shrink(file,max=1600){
  return new Promise((ok,bad)=>{
    const img=new Image(),u=URL.createObjectURL(file);
    img.onload=()=>{
      const k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');
      c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      URL.revokeObjectURL(u);c.toBlob(b=>b?ok(b):bad(new Error('Could not read the photo.')),'image/jpeg',0.86);
    };
    img.onerror=()=>{URL.revokeObjectURL(u);bad(new Error('This file is not a photo we can read. Use JPG, PNG or WebP.'))};
    img.src=u;
  });
}
