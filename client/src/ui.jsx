import {useState,useEffect} from 'react';
import {imageUrl} from './api';
import {useT} from './i18n';
export const go=h=>{location.hash=h};
export const Err=({e})=>e?<p className="err" role="alert">{e}</p>:null;
export const Ok=({m})=>m?<p className="okmsg" role="status">{m}</p>:null;
export const Badge=({kind,children})=><span className={'badge '+kind}>{children}</span>;
export function AuthImg({id,alt=''}){
  const [u,setU]=useState('');
  useEffect(()=>{let x='';imageUrl(id).then(v=>{x=v;setU(v)}).catch(()=>{});return()=>{if(x)URL.revokeObjectURL(x)}},[id]);
  return u?<img src={u} alt={alt} className="photo"/>:<div className="photo ph"/>;
}
export function Pager({page,total,size,onPage}){
  const {t}=useT();const pages=Math.max(1,Math.ceil(total/size));
  return <div className="pager"><button className="btn ghost sm" disabled={page<=1} onClick={()=>onPage(page-1)}>‹</button><span>{page} / {pages}</span><button className="btn ghost sm" disabled={page>=pages} onClick={()=>onPage(page+1)}>›</button></div>;
}
export const Spinner=()=><div className="spin" aria-label="loading"/>;
export function Confidence({v}){
  const p=Math.round((v||0)*100),c=p>=75?'hi':p>=50?'mid':'lo';
  return <div className="conf"><div className={'bar '+c} style={{width:p+'%'}}/><span>{p}%</span></div>;
}
export const date=s=>s?new Date(s).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'';
