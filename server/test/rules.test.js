import test from 'node:test';
import assert from 'node:assert/strict';
import {imageType,quota,interpret,extractJson,matchDisease,clean,isEmail,parseList} from '../src/rules.js';

const KB=[{id:1,name:'Tomato Late Blight',scientific:'Phytophthora infestans'},{id:2,name:'Early Blight',scientific:'Alternaria solani'}];
test('image type is read from the bytes',()=>{
  assert.equal(imageType(Buffer.from([0xFF,0xD8,0xFF,0xE0,0,0,0,0,0,0,0,0])).mime,'image/jpeg');
  assert.equal(imageType(Buffer.concat([Buffer.from([0x89]),Buffer.from('PNG\r\n\x1a\n....')])).mime,'image/png');
  assert.equal(imageType(Buffer.from('RIFF....WEBPVP8 ')).mime,'image/webp');
  assert.equal(imageType(Buffer.from('<?php echo 1; ?>......')),null);
  assert.equal(imageType(Buffer.from('GIF89a......')),null);
});
test('free plan quota',()=>{
  assert.deepEqual(quota({plan:'free',used:3,limit:10}),{allowed:true,left:7});
  assert.equal(quota({plan:'free',used:10,limit:10}).allowed,false);
  assert.equal(quota({plan:'pro',used:999,limit:10}).allowed,true);
});
test('JSON is found inside extra words',()=>{
  assert.deepEqual(extractJson('Here: {"a":1} done'),{a:1});
  assert.equal(extractJson('no json'),null);assert.equal(extractJson('{bad'),null);
});
test('disease names match the knowledge base',()=>{
  assert.equal(matchDisease('late blight',KB)?.id,1);
  assert.equal(matchDisease('Phytophthora infestans',KB)?.id,1);
  assert.equal(matchDisease('Alternaria Solani',KB)?.id,2);
  assert.equal(matchDisease('rust',KB),null);
});
test('confident known disease is accepted without expert',()=>{
  const r=interpret(JSON.stringify({is_plant:true,healthy:false,image_quality:'good',diagnoses:[{disease:'Tomato Late Blight',confidence:0.9,severity:'moderate'}]}),KB);
  assert.equal(r.kind,'disease');assert.equal(r.diseaseId,1);assert.equal(r.needsExpert,false);assert.equal(r.severity,'moderate');
});
test('low confidence, poor photo or unknown disease go to an expert',()=>{
  const j=o=>interpret(JSON.stringify({is_plant:true,healthy:false,diagnoses:[{disease:'Tomato Late Blight',confidence:0.4},...[]],...o}),KB);
  assert.equal(j({}).needsExpert,true);
  assert.equal(j({image_quality:'poor',diagnoses:[{disease:'Tomato Late Blight',confidence:0.95}]}).needsExpert,true);
  const u=interpret(JSON.stringify({is_plant:true,diagnoses:[{disease:'Mystery spot',confidence:0.95}]}),KB);
  assert.equal(u.needsExpert,true);assert.equal(u.diseaseId,null);assert.equal(u.label,'Mystery spot');
});
test('healthy and not-a-plant',()=>{
  assert.equal(interpret('{"is_plant":true,"healthy":true,"diagnoses":[]}',KB).kind,'healthy');
  assert.equal(interpret('{"is_plant":false}',KB).kind,'not_plant');
});
test('bad AI answers are not trusted',()=>{
  assert.equal(interpret('sorry I cannot',KB).ok,false);
  const r=interpret('{"is_plant":true,"diagnoses":[{"disease":"Early Blight","confidence":7,"severity":"extreme"}]}',KB);
  assert.equal(r.confidence,1);assert.equal(r.severity,null);
});
test('text helpers',()=>{
  assert.equal(clean('  a\u0000b  ',10),'ab');assert.equal(isEmail('a@b.rw'),true);assert.equal(isEmail('a@b'),false);
  assert.deepEqual(parseList('["a","b"]'),['a','b']);assert.deepEqual(parseList('oops'),[]);
});
import {normalizePhone,effectivePlan,extendUntil,isOutbreak} from '../src/rules.js';
import {districtOf,DISTRICT_NAMES} from '../src/districts.js';
test('Rwandan phone numbers',()=>{
  assert.equal(normalizePhone('0788 123 456'),'+250788123456');assert.equal(normalizePhone('+250722000111'),'+250722000111');assert.equal(normalizePhone('250731234567'),'+250731234567');
  assert.equal(normalizePhone('12345'),null);assert.equal(normalizePhone('0701234567'),null);assert.equal(normalizePhone(''),null);
});
test('plan lapses after the end date',()=>{
  const now=new Date('2026-12-12T10:00:00');
  assert.equal(effectivePlan('free',null,now),'free');assert.equal(effectivePlan('pro',null,now),'pro');
  assert.equal(effectivePlan('pro','2026-12-12',now),'pro');assert.equal(effectivePlan('pro','2026-12-11',now),'free');
});
test('extending Pro',()=>{
  const now=new Date('2026-12-12T10:00:00Z');
  assert.equal(extendUntil(null,30,now),'2027-01-11');
  assert.equal(extendUntil('2026-12-20',30,now),'2027-01-19');
  assert.equal(extendUntil('2026-11-01',30,now),'2027-01-11');
});
test('outbreak threshold is lower for high-risk diseases',()=>{
  assert.equal(isOutbreak({count:5,risk:'high',threshold:5}),true);assert.equal(isOutbreak({count:5,risk:'medium',threshold:5}),false);assert.equal(isOutbreak({count:10,risk:'medium',threshold:5}),true);
});
test('districts',()=>{assert.equal(DISTRICT_NAMES.length,30);assert.equal(districtOf(' musanze '),'Musanze');assert.equal(districtOf('Paris'),null)});
import {genCode,cleanCode,monthRange,csvCell} from '../src/rules.js';
test('cooperative join codes',()=>{
  const c=genCode();assert.match(c,/^[A-HJKMNP-Z2-9]{8}$/);assert.notEqual(genCode(),genCode());
  assert.equal(cleanCode(' ab-cd 12 3456 '),'ABCD1234');assert.equal(cleanCode(null),'');
});
test('month range',()=>{
  assert.deepEqual(monthRange('2026-12'),{start:'2026-12-01',end:'2027-01-01'});assert.deepEqual(monthRange('2026-02'),{start:'2026-02-01',end:'2026-03-01'});
  assert.equal(monthRange('2026-13'),null);assert.equal(monthRange("2026-1' OR 1=1"),null);assert.equal(monthRange(''),null);
});
test('csv cells are safe in a spreadsheet',()=>{
  assert.equal(csvCell('=HYPERLINK("x")'),`"'=HYPERLINK(""x"")"`);assert.equal(csvCell('+250788'),"'+250788");assert.equal(csvCell('a,b'),'"a,b"');assert.equal(csvCell(null),'');assert.equal(csvCell('Musanze'),'Musanze');
});
