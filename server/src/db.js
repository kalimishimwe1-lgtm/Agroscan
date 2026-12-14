import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import {CROPS,DISEASES} from './seedData.js';
import {DEFAULTS} from './settingsDefaults.js';

export const pool=mysql.createPool({
  host:process.env.DB_HOST||'127.0.0.1',port:+process.env.DB_PORT||3306,user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||'',
  database:process.env.DB_NAME||'agroscan',waitForConnections:true,connectionLimit:10,charset:'utf8mb4'});

export async function initDb(){
  const name=(process.env.DB_NAME||'agroscan').replace(/[^\w]/g,'');
  const c=await mysql.createConnection({host:process.env.DB_HOST||'127.0.0.1',port:+process.env.DB_PORT||3306,user:process.env.DB_USER||'root',password:process.env.DB_PASSWORD||''});
  await c.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);await c.end();
  const T=[
  `CREATE TABLE IF NOT EXISTS users(
    id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(120) NOT NULL,email VARCHAR(190) NOT NULL UNIQUE,password_hash VARCHAR(100) NOT NULL,
    phone VARCHAR(30),district VARCHAR(80),role ENUM('farmer','expert','admin','manager') NOT NULL DEFAULT 'farmer',plan ENUM('free','pro') NOT NULL DEFAULT 'free',
    status ENUM('active','disabled') NOT NULL DEFAULT 'active',coop_id INT NULL,plan_until DATE NULL,sms_optin TINYINT(1) NOT NULL DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS cooperatives(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(150) NOT NULL UNIQUE,district VARCHAR(40),code CHAR(8) NOT NULL UNIQUE,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS crops(id INT AUTO_INCREMENT PRIMARY KEY,slug VARCHAR(40) NOT NULL UNIQUE,name VARCHAR(80) NOT NULL,name_rw VARCHAR(80),emoji VARCHAR(8))`,
  `CREATE TABLE IF NOT EXISTS diseases(
    id INT AUTO_INCREMENT PRIMARY KEY,crop_id INT NOT NULL,name VARCHAR(150) NOT NULL UNIQUE,scientific VARCHAR(200),risk ENUM('low','medium','high') NOT NULL DEFAULT 'medium',
    description TEXT,symptoms TEXT,treatment TEXT,prevention TEXT,FOREIGN KEY(crop_id) REFERENCES crops(id))`,
  `CREATE TABLE IF NOT EXISTS scans(
    id INT AUTO_INCREMENT PRIMARY KEY,user_id INT NOT NULL,crop_id INT NOT NULL,image_file VARCHAR(80) NOT NULL,mime VARCHAR(20) NOT NULL,notes VARCHAR(500),district VARCHAR(40) NULL,
    status ENUM('queued','analyzing','completed','failed') NOT NULL DEFAULT 'queued',source ENUM('ai','expert') NULL,
    disease_id INT NULL,label VARCHAR(160),confidence FLOAT NULL,severity ENUM('mild','moderate','severe') NULL,needs_expert TINYINT(1) NOT NULL DEFAULT 0,
    review_requested TINYINT(1) NOT NULL DEFAULT 0,note TEXT,alts TEXT,expert_id INT NULL,error VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,completed_at TIMESTAMP NULL,INDEX(user_id,created_at),INDEX(status,needs_expert),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(crop_id) REFERENCES crops(id))`,
  `CREATE TABLE IF NOT EXISTS contact_messages(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(120),email VARCHAR(190),subject VARCHAR(200),message TEXT,status ENUM('new','read','done') NOT NULL DEFAULT 'new',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS audit_log(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT NULL,action VARCHAR(60),detail VARCHAR(400),ip VARCHAR(60),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS settings(k VARCHAR(60) PRIMARY KEY,v TEXT)`,
  `CREATE TABLE IF NOT EXISTS payments(
    id INT AUTO_INCREMENT PRIMARY KEY,user_id INT NOT NULL,provider ENUM('mtn_momo','manual') NOT NULL,reference CHAR(36) NOT NULL UNIQUE,phone VARCHAR(20),
    amount INT NOT NULL,currency VARCHAR(5) NOT NULL,plan_days INT NOT NULL,status ENUM('pending','paid','failed') NOT NULL DEFAULT 'pending',
    error VARCHAR(200),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,paid_at TIMESTAMP NULL,INDEX(user_id),INDEX(status),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS alerts(
    id INT AUTO_INCREMENT PRIMARY KEY,district VARCHAR(40) NOT NULL,disease_id INT NULL,title VARCHAR(200) NOT NULL,message VARCHAR(500) NOT NULL,count INT NULL,
    auto TINYINT(1) NOT NULL DEFAULT 1,sms_sent INT NOT NULL DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,INDEX(district,created_at))`,
  `CREATE TABLE IF NOT EXISTS listings(
    id INT AUTO_INCREMENT PRIMARY KEY,user_id INT NOT NULL,crop_id INT NOT NULL,product VARCHAR(100) NOT NULL,quantity_kg INT NOT NULL,price_per_kg INT NOT NULL,district VARCHAR(40) NOT NULL,
    description VARCHAR(500),status ENUM('active','sold','removed') NOT NULL DEFAULT 'active',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,INDEX(status,created_at),INDEX(district),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(crop_id) REFERENCES crops(id))`];
  for(const q of T)await pool.query(q);
  // upgrades for databases created by an earlier version
  for(const q of ["ALTER TABLE users ADD COLUMN plan_until DATE NULL","ALTER TABLE users ADD COLUMN sms_optin TINYINT(1) NOT NULL DEFAULT 0","ALTER TABLE scans ADD COLUMN district VARCHAR(40) NULL","ALTER TABLE users ADD COLUMN coop_id INT NULL"])
    try{await pool.query(q)}catch(e){if(e.code!=='ER_DUP_FIELDNAME')throw e}
  const [[col]]=await pool.query("SHOW COLUMNS FROM users LIKE 'role'");
  if(col&&!String(col.Type).includes('manager'))await pool.query("ALTER TABLE users MODIFY role ENUM('farmer','expert','admin','manager') NOT NULL DEFAULT 'farmer'");
  for(const [k,v] of Object.entries(DEFAULTS))await pool.query('INSERT IGNORE INTO settings(k,v) VALUES(?,?)',[k,v]);
  for(const [slug,n,rw,e] of CROPS)await pool.query('INSERT IGNORE INTO crops(slug,name,name_rw,emoji) VALUES(?,?,?,?)',[slug,n,rw,e]);
  const [crops]=await pool.query('SELECT id,slug FROM crops');const id=Object.fromEntries(crops.map(c=>[c.slug,c.id]));
  for(const [crop,n,sci,risk,desc,sym,tr,pre] of DISEASES)
    await pool.query('INSERT IGNORE INTO diseases(crop_id,name,scientific,risk,description,symptoms,treatment,prevention) VALUES(?,?,?,?,?,?,?,?)',[id[crop],n,sci,risk,desc,JSON.stringify(sym),JSON.stringify(tr),JSON.stringify(pre)]);
  const {ADMIN_EMAIL,ADMIN_PASSWORD}=process.env;
  if(ADMIN_EMAIL&&ADMIN_PASSWORD){
    if(process.env.NODE_ENV==='production'&&ADMIN_PASSWORD==='ChangeMe12345')throw Object.assign(new Error('Change ADMIN_PASSWORD before running in production'),{code:'WEAK_ADMIN_PASSWORD'});
    const [[x]]=await pool.query('SELECT id FROM users WHERE email=?',[ADMIN_EMAIL.trim().toLowerCase()]);
    if(!x){await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES('Administrator',?,?,'admin')",[ADMIN_EMAIL.trim().toLowerCase(),await bcrypt.hash(ADMIN_PASSWORD,10)]);console.log('Admin account created for '+ADMIN_EMAIL)}
  }
}
export const audit=(req,action,detail,userId)=>pool.query('INSERT INTO audit_log(user_id,action,detail,ip) VALUES(?,?,?,?)',[userId??req?.user?.id??null,action,String(detail||'').slice(0,400),req?.ip||null]).catch(()=>{});
