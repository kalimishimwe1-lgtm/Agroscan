import 'dotenv/config';
import fs from 'node:fs';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

// first run: create a random JWT secret in server/.env so nobody has to
if(!process.env.JWT_SECRET){
  process.env.JWT_SECRET=crypto.randomBytes(48).toString('hex');
  try{fs.appendFileSync('.env',`\nJWT_SECRET=${process.env.JWT_SECRET}\n`);console.log('Created a random JWT_SECRET in server/.env')}catch(e){console.warn('Could not save JWT_SECRET; sessions will end when the server restarts.')}
}
const {initDb,pool}=await import('./db.js');
const {default:auth}=await import('./auth.js');
const {default:scans}=await import('./scans.js');
const {default:content}=await import('./content.js');
const {default:expert}=await import('./expert.js');
const {default:admin}=await import('./admin.js');
const {default:payments}=await import('./payments.js');
const {default:market}=await import('./market.js');
const {default:insights}=await import('./insights.js');
const {default:coop}=await import('./coop.js');
const {getSettings}=await import('./settings.js');

const app=express();
if(+process.env.TRUST_PROXY)app.set('trust proxy',+process.env.TRUST_PROXY);
app.disable('x-powered-by');
app.use(helmet({crossOriginResourcePolicy:{policy:'cross-origin'}}));
app.use(cors({origin:(process.env.CLIENT_ORIGIN||'http://localhost:5173').split(',')}));
const limit=(min,max)=>rateLimit({windowMs:min*60000,limit:max,standardHeaders:true,legacyHeaders:false,message:{error:'Too many requests. Please wait a few minutes and try again.'}});
app.use('/api',limit(1,300));
app.use('/api/auth/login',limit(15,20));
app.use('/api/auth/register',limit(60,20));
app.post('/api/scans',limit(60,30));
app.post('/api/contact',limit(60,10));
app.get('/api/market/:id/contact',limit(60,30));
app.post('/api/payments/checkout',limit(60,10));
app.use(express.json({limit:'200kb'}));

app.get('/api/health',(q,s)=>s.json({ok:true}));
app.get('/api/settings',async(q,s)=>{const c=await getSettings();s.json({announcement:c.announcement,registration_open:c.registration_open==='1',free_scans_per_month:+c.free_scans_per_month,ai:!!process.env.ANTHROPIC_API_KEY,sms:!!(process.env.AT_USERNAME&&process.env.AT_API_KEY),pro_price_rwf:+c.pro_price_rwf,pro_days:+c.pro_days})});
app.use('/api/auth',auth);
app.use('/api/scans',scans);
app.use('/api/expert',expert);
app.use('/api/admin',admin);
app.use('/api/payments',payments);
app.use('/api/coop',coop);
app.use('/api/market',market);
app.use('/api',insights);
app.use('/api',content);
app.use('/api',(q,s)=>s.status(404).json({error:'Not found.'}));
app.use((err,req,res,next)=>{
  if(err?.code==='LIMIT_FILE_SIZE')return res.status(400).json({error:'The photo is too large (max 8 MB).'});
  if(err?.name==='MulterError')return res.status(400).json({error:'Could not read the upload.'});
  if(err?.type==='entity.parse.failed')return res.status(400).json({error:'Invalid request.'});
  console.error(err);res.status(500).json({error:'Server error: '+(err.code||'unexpected')});
});
process.on('unhandledRejection',e=>console.error('unhandled',e));

const PORT=+process.env.PORT||5000;
app.listen(PORT,()=>console.log(`AgroScan API on http://localhost:${PORT}`));
(async function connect(){
  try{await initDb();await pool.query('SELECT 1');console.log('PostgreSQL connected. AI analysis:',process.env.ANTHROPIC_API_KEY?'ON':'OFF (scans go to the agronomist queue)')}
  catch(e){
    if(e.code==='28P01'||e.code==='WEAK_ADMIN_PASSWORD'){console.error('\n'+(e.code==='WEAK_ADMIN_PASSWORD'?e.message:'PostgreSQL refused the login. Check DATABASE_URL or PG* settings in server/.env.')+'\n');process.exit(1)}
    console.error('PostgreSQL connection failed ('+(e.code||e.message)+'). Retrying in 5 s...');setTimeout(connect,5000)}
})();
