// App shell is cached so AgroScan opens without internet. API calls are never cached, except the public crop and disease lists.
const V='agro-v2',SHELL=['/','/icon.svg','/manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.startsWith('/api/')){
    if(/^\/api\/(crops|diseases)/.test(u.pathname)&&!r.headers.get('authorization')){
      e.respondWith(fetch(r).then(x=>{const c=x.clone();caches.open(V).then(k=>k.put(r,c));return x}).catch(()=>caches.match(r)));
    }
    return;
  }
  if(r.mode==='navigate'){e.respondWith(fetch(r).catch(()=>caches.match('/')));return}
  e.respondWith(caches.match(r).then(h=>h||fetch(r).then(x=>{if(x.ok&&u.pathname.startsWith('/assets/')){const c=x.clone();caches.open(V).then(k=>k.put(r,c))}return x})));
});
