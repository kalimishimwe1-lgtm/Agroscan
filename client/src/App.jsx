import {useState,useEffect} from 'react';
import {api,upload,setToken,hasToken} from './api';
import {LangCtx,initialLang,saveLang,useT} from './i18n';
import {go} from './ui';
import Home from './pages/Home';
import Auth from './pages/Auth';
import Scan from './pages/Scan';
import History from './pages/History';
import ScanView from './pages/ScanView';
import Library from './pages/Library';
import Contact from './pages/Contact';
import Profile from './pages/Profile';
import Expert from './pages/Expert';
import Admin from './pages/Admin';
import Upgrade from './pages/Upgrade';
import Outbreaks from './pages/Outbreaks';
import Market from './pages/Market';
import Coop from './pages/Coop';
import {flushQueue} from './offline';

function Nav({user,onLogout,site,hash}){
  const {t,lang,setLang}=useT();const [open,setOpen]=useState(false);
  const L=(h,k)=><a href={'#'+h} onClick={()=>setOpen(false)}>{t(k)}</a>;
  if(user){
    const route=(hash.slice(1)||'/').split('/').filter(Boolean)[0]||'';
    const links=[
      {to:'/',key:'nav_home',icon:'⌂',roles:null},
      {to:'/scan',key:'nav_scan',icon:'◎',roles:['farmer']},
      {to:'/history',key:'nav_history',icon:'◷',roles:['farmer']},
      {to:'/market',key:'nav_market',icon:'◇',roles:['farmer']},
      {to:'/outbreaks',key:'nav_outbreaks',icon:'⌖',roles:null},
      {to:'/coop',key:'nav_coop',icon:'♧',roles:['manager']},
      {to:'/expert',key:'nav_expert',icon:'✚',roles:['expert','admin']},
      {to:'/admin',key:'nav_admin',icon:'⚙',roles:['admin']},
      {to:'/library',key:'nav_library',icon:'▤',roles:null},
      {to:'/contact',key:'nav_contact',icon:'✉',roles:null}
    ].filter(x=>!x.roles||x.roles.includes(user.role));
    const title=links.find(x=>x.to.slice(1)===route)?.key||(route==='profile'?'profile':route==='upgrade'?'upgrade_t':'nav_home');
    return <>
      {site.announcement&&<div className="banner workspace-announcement">📢 {site.announcement}</div>}
      <aside className={'workspace-sidebar'+(open?' open':'')}>
        <a className="workspace-brand" href="#/"><img src="/icon.svg" alt="" width="34" height="34"/><span>AgroScan<small>Rwanda</small></span></a>
        <nav className="workspace-links" aria-label="Main navigation">
          {links.map(x=><a key={x.to} href={'#'+x.to} onClick={()=>setOpen(false)} className={route===x.to.slice(1)?'active':''} aria-current={route===x.to.slice(1)?'page':undefined}><span className="workspace-icon" aria-hidden="true">{x.icon}</span>{t(x.key)}</a>)}
          {user.role==='farmer'&&user.plan!=='pro'&&<a href="#/upgrade" onClick={()=>setOpen(false)} className={route==='upgrade'?'active':''}><span className="workspace-icon" aria-hidden="true">★</span>{t('upgrade')}</a>}
        </nav>
        <div className="workspace-sidebar-bottom">
          <a href="#/profile" onClick={()=>setOpen(false)} className={route==='profile'?'active':''}><span className="workspace-avatar">{user.name?.charAt(0)?.toUpperCase()}</span><span className="workspace-user"><b>{user.name}</b><small>{t(user.role==='farmer'?'farmer':user.role==='manager'?'nav_coop':user.role==='expert'?'nav_expert':'nav_admin')}</small></span></a>
          <button className="workspace-logout" onClick={onLogout}>↪ {t('logout')}</button>
        </div>
      </aside>
      {open&&<button className="workspace-scrim" aria-label="Close navigation" onClick={()=>setOpen(false)}/>}
      <header className="workspace-topbar">
        <button className="workspace-menu" aria-label="Open navigation" aria-expanded={open} onClick={()=>setOpen(!open)}>☰</button>
        <div className="workspace-crumb"><span>AgroScan</span><b>/</b><strong>{t(title)}</strong></div>
        <div className="workspace-top-actions">
          <span className="langs">{['rw','en'].map(l=><button key={l} className={lang===l?'on':''} onClick={()=>setLang(l)}>{l.toUpperCase()}</button>)}</span>
          <a className="workspace-top-profile" href="#/profile" aria-label={t('profile')}><span className="workspace-avatar">{user.name?.charAt(0)?.toUpperCase()}</span><span>{user.name.split(' ')[0]}</span></a>
        </div>
      </header>
    </>;
  }
  return <>
    {site.announcement&&<div className="banner">📢 {site.announcement}</div>}
    <header className="nav"><div className="wrap navin">
      <a className="logo" href="#/"><img src="/icon.svg" alt="" width="30" height="30"/>AgroScan <small>Rwanda</small></a>
      <button className="burger" aria-label="menu" onClick={()=>setOpen(!open)}>☰</button>
      <nav className={open?'open':''}>
        {L('/','nav_home')}{user&&user.role==='farmer'&&L('/scan','nav_scan')}{user&&user.role==='farmer'&&L('/history','nav_history')}{user&&user.role==='farmer'&&L('/market','nav_market')}{user&&L('/outbreaks','nav_outbreaks')}{L('/library','nav_library')}{L('/contact','nav_contact')}
        {user&&['expert','admin'].includes(user.role)&&L('/expert','nav_expert')}{user?.role==='admin'&&L('/admin','nav_admin')}{user?.role==='manager'&&L('/coop','nav_coop')}
        <span className="sp"/>
        <span className="langs">{['rw','en'].map(l=><button key={l} className={lang===l?'on':''} onClick={()=>setLang(l)}>{l.toUpperCase()}</button>)}</span>
        {user?.role==='farmer'&&user.plan!=='pro'&&<a className="btn sm gold" href="#/upgrade" onClick={()=>setOpen(false)}>⭐ {t('upgrade')}</a>}
        {user?<><a href="#/profile" onClick={()=>setOpen(false)}>👤 {user.name.split(' ')[0]}</a><button className="btn ghost sm" onClick={onLogout}>{t('logout')}</button></>
          :<><a href="#/login">{t('login')}</a><a className="btn sm" href="#/register">{t('register')}</a></>}
      </nav></div></header></>;
}

export default function App(){
  const [lang,setL]=useState(initialLang);const setLang=l=>{setL(l);saveLang(l)};
  const [user,setUser]=useState(null),[ready,setReady]=useState(!hasToken()),[hash,setHash]=useState(location.hash||'#/'),[site,setSite]=useState({});
  useEffect(()=>{const h=()=>{setHash(location.hash||'#/');window.scrollTo(0,0)};window.addEventListener('hashchange',h);return()=>window.removeEventListener('hashchange',h)},[]);
  useEffect(()=>{if(hasToken())api('/auth/me').then(r=>setUser(r.user)).catch(e=>{if(e.status===401)setToken('')}).finally(()=>setReady(true))},[]);
  useEffect(()=>{const f=()=>{setToken('');setUser(null);go('/login')};window.addEventListener('agro-unauthorized',f);return()=>window.removeEventListener('agro-unauthorized',f)},[]);
  useEffect(()=>{api('/settings').then(setSite).catch(()=>{})},[user]);
  useEffect(()=>{if(!user||user.role!=='farmer')return;const f=()=>flushQueue(upload);f();window.addEventListener('online',f);return()=>window.removeEventListener('online',f)},[user]);
  const logout=()=>{setToken('');setUser(null);go('/')};
  const login=(u)=>{setUser(u);go(u.role==='farmer'?'/scan':u.role==='admin'?'/admin':u.role==='manager'?'/coop':'/expert')};
  const parts=(hash.slice(1)||'/').split('/').filter(Boolean),route=parts[0]||'',id=parts[1];
  const guard=(roles,el)=>!ready?<p className="wrap pad">…</p>:!user?<Auth mode="login" onAuth={login} next/>:roles&&!roles.includes(user.role)?<p className="wrap pad">403</p>:el;
  let page;
  switch(route){
    case '':page=<Home user={user} site={site}/>;break;
    case 'login':page=<Auth mode="login" onAuth={login}/>;break;
    case 'register':page=<Auth mode="register" onAuth={login} site={site}/>;break;
    case 'scan':page=id?guard(null,<ScanView id={id} user={user}/>):guard(['farmer'],<Scan user={user}/>);break;
    case 'history':page=guard(['farmer'],<History/>);break;
    case 'upgrade':page=guard(['farmer'],<Upgrade user={user} onUser={setUser}/>);break;
    case 'outbreaks':page=guard(null,<Outbreaks user={user}/>);break;
    case 'market':page=guard(['farmer'],<Market user={user}/>);break;
    case 'coop':page=guard(['manager'],<Coop user={user}/>);break;
    case 'library':page=<Library/>;break;
    case 'contact':page=<Contact/>;break;
    case 'profile':page=guard(null,<Profile user={user} onUser={setUser}/>);break;
    case 'expert':page=guard(['expert','admin'],<Expert/>);break;
    case 'admin':page=guard(['admin'],<Admin user={user} site={site} onSite={()=>api('/settings').then(setSite)}/>);break;
    default:page=<Home user={user} site={site}/>;
  }
  return <LangCtx.Provider value={{lang,setLang}}><div className={user?'workspace':'public-site'}><Nav user={user} onLogout={logout} site={site} hash={hash}/><main>{page}</main>
    <Foot/></div></LangCtx.Provider>;
}
function Foot(){const {t}=useT();return <footer className="foot"><div className="wrap">{t('footer')}</div></footer>}
