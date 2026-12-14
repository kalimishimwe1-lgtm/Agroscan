import {useState,useEffect} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
export default function Home({user}){
  const {t,lang}=useT();const [crops,setCrops]=useState([]);
  const [al,setAl]=useState([]);
  useEffect(()=>{if(user)api('/alerts').then(r=>setAl(r.rows.slice(0,2))).catch(()=>{})},[user]);
  useEffect(()=>{api('/crops').then(r=>setCrops(r.crops)).catch(()=>{})},[]);
  const cta=!user?'#/register':user.role==='farmer'?'#/scan':user.role==='admin'?'#/admin':user.role==='manager'?'#/coop':'#/expert';
  return <>
    {al.length>0&&<div className="wrap">{al.map(a=><div key={a.id} className="note" style={{marginTop:12}}>🔔 <b>{a.title}</b> — {a.message} <a href="#/outbreaks">{t('out_t')}</a></div>)}</div>}
    <section className="hero"><div className="wrap herogrid">
      <div><h1>{t('hero_title')}</h1><p className="lead">{t('hero_sub')}</p>
        <div className="row"><a className="btn lg" href={cta}>{t('hero_cta')}</a><a className="btn ghost lg" href="#/library">{t('hero_lib')}</a></div></div>
      <div className="heroart" aria-hidden="true"><div className="leaf">🌿</div><div className="chip c1">✔ {t('healthy')}</div><div className="chip c2">⚠ {t('sev_moderate')}</div><div className="chip c3">👩‍🌾</div></div>
    </div></section>
    <section className="wrap pad"><h2 className="center">{t('how')}</h2>
      <div className="steps">{[['📸','h1t','h1d'],['🔎','h2t','h2d'],['🌱','h3t','h3d']].map(([i,a,b])=><div className="card step" key={a}><div className="ico">{i}</div><h3>{t(a)}</h3><p>{t(b)}</p></div>)}</div></section>
    <section className="wrap pad"><h2 className="center">{t('crops_title')}</h2>
      <div className="cropgrid">{crops.map(c=><a key={c.id} className="card crop" href="#/library"><span>{c.emoji}</span><b>{lang==='rw'&&c.name_rw?c.name_rw:c.name}</b></a>)}</div></section>
    <section className="wrap pad"><div className="card trust"><h3>🤝 {t('trust_t')}</h3><p>{t('trust_d')}</p></div></section>
  </>;
}
