import {useState} from 'react';
import {api} from '../api';
import {useT} from '../i18n';
import {Err,Ok} from '../ui';
export default function Contact(){
  const {t}=useT();const [f,setF]=useState({name:'',email:'',subject:'',message:''}),[err,setErr]=useState(''),[ok,setOk]=useState('');
  const s=k=>e=>setF({...f,[k]:e.target.value});
  const submit=async e=>{e.preventDefault();setErr('');setOk('');try{await api('/contact',{method:'POST',body:f});setOk(t('sent'));setF({name:'',email:'',subject:'',message:''})}catch(x){setErr(x.message)}};
  return <div className="wrap narrow pad"><form className="card form" onSubmit={submit}><h2>{t('contact_t')}</h2><p className="muted">{t('contact_sub')}</p>
    <div className="two"><label>{t('name')}<input value={f.name} onChange={s('name')} required/></label><label>{t('email')}<input type="email" value={f.email} onChange={s('email')} required/></label></div>
    <label>{t('subject')}<input value={f.subject} onChange={s('subject')}/></label>
    <label>{t('message')}<textarea rows="5" value={f.message} onChange={s('message')} required/></label>
    <Err e={err}/><Ok m={ok}/><button className="btn lg">{t('send')}</button></form></div>;
}
