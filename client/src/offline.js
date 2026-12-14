// Scans taken without internet are kept in the phone (IndexedDB) and sent when the connection returns.
const DB='agroscan',STORE='pending';
const open=()=>new Promise((ok,bad)=>{
  if(!window.indexedDB)return bad(new Error('no idb'));
  const r=indexedDB.open(DB,1);
  r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id',autoIncrement:true});
  r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);
});
const tx=async(mode,fn)=>{const db=await open();return new Promise((ok,bad)=>{const t=db.transaction(STORE,mode),s=t.objectStore(STORE),q=fn(s);t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>bad(t.error)})};
export const queueScan=item=>tx('readwrite',s=>s.add({...item,at:Date.now()}));
export const pendingScans=()=>tx('readonly',s=>s.getAll()).then(x=>x||[]).catch(()=>[]);
export const dropScan=id=>tx('readwrite',s=>s.delete(id));
let busy=false;
// send everything that waits; stops at the first network failure; drops items the server refuses for good
export async function flushQueue(upload){
  if(busy||!navigator.onLine)return 0;busy=true;let sent=0;
  try{
    for(const it of await pendingScans()){
      const fd=new FormData();fd.append('crop_id',it.crop_id);fd.append('notes',it.notes||'');fd.append('lang',it.lang||'en');fd.append('image',it.blob,'leaf.jpg');
      try{await upload('/scans',fd);await dropScan(it.id);sent++}
      catch(e){if(e.status&&e.status<500&&e.status!==401&&e.status!==429)await dropScan(it.id);else break}
    }
  }finally{busy=false}
  if(sent)window.dispatchEvent(new Event('agro-queue'));
  return sent;
}
