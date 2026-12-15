import fs from 'node:fs/promises';
import path from 'node:path';
import {createClient} from '@supabase/supabase-js';

const driver=process.env.IMAGE_STORAGE||'local';
const UPLOADS=path.resolve(process.env.UPLOAD_DIR||'uploads');
const config={
  url:process.env.SUPABASE_URL?.replace(/\/+$/,''),
  key:process.env.SUPABASE_SECRET_KEY,
  bucket:process.env.SUPABASE_STORAGE_BUCKET
};

if(!['local','supabase'].includes(driver))throw new Error('IMAGE_STORAGE must be local or supabase.');
if(driver==='supabase'&&(!config.url||!config.key||!config.bucket))throw new Error('Supabase image storage requires SUPABASE_URL, SUPABASE_SECRET_KEY, and SUPABASE_STORAGE_BUCKET.');
if(driver==='local')await fs.mkdir(UPLOADS,{recursive:true});
const supabase=driver==='supabase'?createClient(config.url,config.key,{
  auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},
  global:{fetch:(input,init={})=>fetch(input,{...init,signal:init.signal||AbortSignal.timeout(30000)})}
}):null;

function safeKey(key){
  if(!key||path.basename(key)!==key)throw new Error('Invalid image key.');
  return key;
}

export async function saveImage(key,buffer,mime){
  safeKey(key);
  if(driver==='local')return fs.writeFile(path.join(UPLOADS,key),buffer,{flag:'wx'});
  const {error}=await supabase.storage.from(config.bucket).upload(key,buffer,{contentType:mime,cacheControl:'3600',upsert:false});
  if(error)throw new Error(`Supabase Storage upload failed: ${error.message}`);
}

export async function readImage(key){
  safeKey(key);
  if(driver==='local')return fs.readFile(path.join(UPLOADS,key));
  const {data,error}=await supabase.storage.from(config.bucket).download(key);
  if(error)throw new Error(`Supabase Storage download failed: ${error.message}`);
  return Buffer.from(await data.arrayBuffer());
}

export async function deleteImage(key){
  safeKey(key);
  if(driver==='local')return fs.rm(path.join(UPLOADS,key),{force:true});
  const {error}=await supabase.storage.from(config.bucket).remove([key]);
  if(error)throw new Error(`Supabase Storage delete failed: ${error.message}`);
}
