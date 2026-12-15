import test from 'node:test';
import assert from 'node:assert/strict';

process.env.IMAGE_STORAGE='supabase';
process.env.SUPABASE_URL='https://project.supabase.co/';
process.env.SUPABASE_SECRET_KEY='test-secret-key';
process.env.SUPABASE_STORAGE_BUCKET='scan-images';

const originalFetch=globalThis.fetch;
const requests=[];
let fail=false;
globalThis.fetch=async(url,options={})=>{
  requests.push({url:String(url),options});
  if(fail)return new Response(JSON.stringify({statusCode:'503',error:'StorageError',message:'Storage unavailable'}),{status:503,headers:{'Content-Type':'application/json'}});
  if(options.method==='GET')return new Response(Buffer.from('leaf image'),{status:200,headers:{'Content-Type':'image/jpeg'}});
  return new Response(JSON.stringify({Key:'scan-images/abc123.jpg'}),{status:200,headers:{'Content-Type':'application/json'}});
};
const {saveImage,readImage,deleteImage}=await import('../src/storage.js');

test('Supabase Storage keeps private scan objects accessible through the API',async()=>{
  try{
    const image=Buffer.from('leaf image');
    await saveImage('abc123.jpg',image,'image/jpeg');
    assert.match(requests[0].url,/\/storage\/v1\/object\/scan-images\/abc123\.jpg$/);
    assert.equal(requests[0].options.method,'POST');
    assert.equal(new Headers(requests[0].options.headers).get('apikey'),'test-secret-key');
    assert.deepEqual(requests[0].options.body,image);

    assert.deepEqual(await readImage('abc123.jpg'),image);
    assert.equal(requests[1].options.method,'GET');

    await deleteImage('abc123.jpg');
    assert.match(requests[2].url,/\/storage\/v1\/object\/scan-images$/);
    assert.equal(requests[2].options.method,'DELETE');
    assert.deepEqual(JSON.parse(requests[2].options.body),{prefixes:['abc123.jpg']});

    fail=true;
    await assert.rejects(readImage('abc123.jpg'),/Supabase Storage download failed:/);
  }finally{
    globalThis.fetch=originalFetch;
  }
});
