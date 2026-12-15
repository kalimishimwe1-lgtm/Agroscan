import pg from 'pg';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import {CROPS,DISEASES} from './seedData.js';
import {DEFAULTS} from './settingsDefaults.js';

const {Pool,types}=pg;
types.setTypeParser(20,value=>Number(value));
const databaseCa=fs.readFileSync(new URL('../certs/prod-ca-2021.crt',import.meta.url),'utf8');
const connection=process.env.DATABASE_URL?{
  connectionString:process.env.DATABASE_URL,
  ssl:{ca:databaseCa,rejectUnauthorized:true}
}:{
  host:process.env.PGHOST||'127.0.0.1',port:+process.env.PGPORT||5432,
  user:process.env.PGUSER||'agro',password:process.env.PGPASSWORD||'',database:process.env.PGDATABASE||'agroscan'
};
const client=new Pool({...connection,max:5,connectionTimeoutMillis:10000});

export function bindParameters(sql){
  let out='',index=0,single=false,double=false;
  for(let i=0;i<sql.length;i++){
    const ch=sql[i];
    if(ch==="'"&&!double){
      out+=ch;
      if(single&&sql[i+1]==="'"){out+=sql[++i];continue}
      single=!single;continue;
    }
    if(ch==='"'&&!single){double=!double;out+=ch;continue}
    if(ch==='?'&&!single&&!double){out+='$'+(++index);continue}
    out+=ch;
  }
  return out;
}

export const pool={
  async query(sql,params=[]){
    const result=await client.query(bindParameters(sql),params);
    const metadata={affectedRows:result.rowCount||0,insertId:result.rows[0]?.id};
    return result.command==='SELECT'?[result.rows,metadata]:[metadata,result.rows];
  },
  async end(){await client.end()}
};

export async function initDb(){
  const tables=[
    `CREATE TABLE IF NOT EXISTS users(
      id SERIAL PRIMARY KEY,name VARCHAR(120) NOT NULL,email VARCHAR(190) NOT NULL UNIQUE,password_hash VARCHAR(100) NOT NULL,
      phone VARCHAR(30),district VARCHAR(80),role VARCHAR(16) NOT NULL DEFAULT 'farmer' CHECK(role IN('farmer','expert','admin','manager')),
      plan VARCHAR(8) NOT NULL DEFAULT 'free' CHECK(plan IN('free','pro')),status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK(status IN('active','disabled')),
      coop_id INTEGER,plan_until DATE,sms_optin SMALLINT NOT NULL DEFAULT 0,created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS cooperatives(
      id SERIAL PRIMARY KEY,name VARCHAR(150) NOT NULL UNIQUE,district VARCHAR(40),code CHAR(8) NOT NULL UNIQUE,created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS crops(
      id SERIAL PRIMARY KEY,slug VARCHAR(40) NOT NULL UNIQUE,name VARCHAR(80) NOT NULL,name_rw VARCHAR(80),emoji VARCHAR(8))`,
    `CREATE TABLE IF NOT EXISTS diseases(
      id SERIAL PRIMARY KEY,crop_id INTEGER NOT NULL REFERENCES crops(id),name VARCHAR(150) NOT NULL UNIQUE,scientific VARCHAR(200),
      risk VARCHAR(8) NOT NULL DEFAULT 'medium' CHECK(risk IN('low','medium','high')),description TEXT,symptoms TEXT,treatment TEXT,prevention TEXT)`,
    `CREATE TABLE IF NOT EXISTS scans(
      id SERIAL PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,crop_id INTEGER NOT NULL REFERENCES crops(id),
      image_file VARCHAR(80) NOT NULL,mime VARCHAR(20) NOT NULL,notes VARCHAR(500),district VARCHAR(40),
      status VARCHAR(16) NOT NULL DEFAULT 'queued' CHECK(status IN('queued','analyzing','completed','failed')),
      source VARCHAR(8) CHECK(source IN('ai','expert')),disease_id INTEGER,label VARCHAR(160),confidence REAL,
      severity VARCHAR(10) CHECK(severity IN('mild','moderate','severe')),needs_expert SMALLINT NOT NULL DEFAULT 0,
      review_requested SMALLINT NOT NULL DEFAULT 0,note TEXT,alts TEXT,expert_id INTEGER,error VARCHAR(255),
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,completed_at TIMESTAMPTZ)`,
    `CREATE TABLE IF NOT EXISTS contact_messages(
      id SERIAL PRIMARY KEY,name VARCHAR(120),email VARCHAR(190),subject VARCHAR(200),message TEXT,
      status VARCHAR(8) NOT NULL DEFAULT 'new' CHECK(status IN('new','read','done')),created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS audit_log(
      id SERIAL PRIMARY KEY,user_id INTEGER,action VARCHAR(60),detail VARCHAR(400),ip VARCHAR(60),created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS settings(k VARCHAR(60) PRIMARY KEY,v TEXT)`,
    `CREATE TABLE IF NOT EXISTS payments(
      id SERIAL PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider VARCHAR(16) NOT NULL CHECK(provider IN('mtn_momo','manual')),reference CHAR(36) NOT NULL UNIQUE,phone VARCHAR(20),
      amount INTEGER NOT NULL,currency VARCHAR(5) NOT NULL,plan_days INTEGER NOT NULL,
      status VARCHAR(8) NOT NULL DEFAULT 'pending' CHECK(status IN('pending','paid','failed')),error VARCHAR(200),
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,paid_at TIMESTAMPTZ)`,
    `CREATE TABLE IF NOT EXISTS alerts(
      id SERIAL PRIMARY KEY,district VARCHAR(40) NOT NULL,disease_id INTEGER,title VARCHAR(200) NOT NULL,message VARCHAR(500) NOT NULL,
      count INTEGER,auto SMALLINT NOT NULL DEFAULT 1,sms_sent INTEGER NOT NULL DEFAULT 0,created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    `CREATE TABLE IF NOT EXISTS listings(
      id SERIAL PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,crop_id INTEGER NOT NULL REFERENCES crops(id),
      product VARCHAR(100) NOT NULL,quantity_kg INTEGER NOT NULL,price_per_kg INTEGER NOT NULL,district VARCHAR(40) NOT NULL,
      description VARCHAR(500),status VARCHAR(8) NOT NULL DEFAULT 'active' CHECK(status IN('active','sold','removed')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)`
  ];
  for(const sql of tables)await pool.query(sql);
  const indexes=[
    'CREATE INDEX IF NOT EXISTS scans_user_created_idx ON scans(user_id,created_at)',
    'CREATE INDEX IF NOT EXISTS scans_status_needs_expert_idx ON scans(status,needs_expert)',
    'CREATE INDEX IF NOT EXISTS payments_user_id_idx ON payments(user_id)',
    'CREATE INDEX IF NOT EXISTS payments_status_idx ON payments(status)',
    'CREATE INDEX IF NOT EXISTS alerts_district_created_idx ON alerts(district,created_at)',
    'CREATE INDEX IF NOT EXISTS listings_status_created_idx ON listings(status,created_at)',
    'CREATE INDEX IF NOT EXISTS listings_district_idx ON listings(district)'
  ];
  for(const sql of indexes)await pool.query(sql);
  for(const [k,v] of Object.entries(DEFAULTS))await pool.query('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO NOTHING',[k,v]);
  for(const [slug,n,rw,e] of CROPS)await pool.query('INSERT INTO crops(slug,name,name_rw,emoji) VALUES(?,?,?,?) ON CONFLICT(slug) DO NOTHING',[slug,n,rw,e]);
  const [crops]=await pool.query('SELECT id,slug FROM crops');const id=Object.fromEntries(crops.map(c=>[c.slug,c.id]));
  for(const [crop,n,sci,risk,desc,sym,tr,pre] of DISEASES)
    await pool.query('INSERT INTO diseases(crop_id,name,scientific,risk,description,symptoms,treatment,prevention) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(name) DO NOTHING',[id[crop],n,sci,risk,desc,JSON.stringify(sym),JSON.stringify(tr),JSON.stringify(pre)]);
  const {ADMIN_EMAIL,ADMIN_PASSWORD}=process.env;
  if(ADMIN_EMAIL&&ADMIN_PASSWORD){
    if(process.env.NODE_ENV==='production'&&ADMIN_PASSWORD==='ChangeMe12345')throw Object.assign(new Error('Change ADMIN_PASSWORD before running in production'),{code:'WEAK_ADMIN_PASSWORD'});
    const [[x]]=await pool.query('SELECT id FROM users WHERE email=?',[ADMIN_EMAIL.trim().toLowerCase()]);
    if(!x)await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES('Administrator',?,?,'admin')",[ADMIN_EMAIL.trim().toLowerCase(),await bcrypt.hash(ADMIN_PASSWORD,10)]);
  }
}
export const audit=(req,action,detail,userId)=>pool.query('INSERT INTO audit_log(user_id,action,detail,ip) VALUES(?,?,?,?)',[userId??req?.user?.id??null,action,String(detail||'').slice(0,400),req?.ip||null]).catch(()=>{});
