import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
createRoot(document.getElementById('root')).render(<App/>);
if('serviceWorker' in navigator){
  if(import.meta.env.PROD)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
  else{ // in development remove any service worker left by another project on this address (e.g. localhost:5173)
    navigator.serviceWorker.getRegistrations().then(rs=>{rs.forEach(r=>r.unregister());if(rs.length&&window.caches)caches.keys().then(k=>k.forEach(x=>caches.delete(x))).then(()=>location.reload())}).catch(()=>{});
  }
}
