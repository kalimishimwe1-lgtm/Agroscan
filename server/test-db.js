
  import dotenv from 'dotenv';
  import path from 'node:path';
  import {fileURLToPath} from 'node:url';

  const serverDirectory=path.dirname(fileURLToPath(import.meta.url));
  dotenv.config({path:path.join(serverDirectory,'.env')});
  const {pool}=await import('./src/db.js');

  try {
    const [rows]=await pool.query('SELECT NOW() AS now');
    console.log('SUCCESS: Agroscan connected to Supabase!');
    console.log('Database time:',rows[0].now);
  } catch(error) {
    console.error('DATABASE ERROR:',error.message);
    process.exitCode=1;
  } finally {
    await pool.end();
  }
