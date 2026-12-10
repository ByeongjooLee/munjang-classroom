import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import worker from './source/worker.mjs';
const sqlite=new DatabaseSync(':memory:');
const DB={prepare(q){let p=[];return {bind(...a){p=a;return this},async first(){return sqlite.prepare(q).get(...p)||null},async all(){return {results:sqlite.prepare(q).all(...p)}},async run(){const r=sqlite.prepare(q).run(...p);return {meta:{changes:r.changes}}}}},async batch(items){return Promise.all(items.map(s=>s.run()))}};
async function suite(fetcher,label){
 async function api(action,data,token,status=200){const r=await fetcher('/api/'+action,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})});const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;}
 const teacher=(await api('login',{action:'create',title:'direct-test',pass:'1234'})).token;
 const outsider=(await api('login',{action:'create',title:'outside-test',pass:'1234'})).token;
 const student=async(name,room='direct-test')=>(await api('login',{action:'student',room,name,pass:'1234'})).token;
 const a=await student('A'),b=await student('B'),c=await student('C'),other=await student('Z','outside-test');
 const aid=(await api('state',null,a)).id,bid=(await api('state',null,b)).id,oid=(await api('state',null,other)).id;
 const edits=[{at:0,del:0,add:'원고 본문〔1〕',note:{id:1,text:'출처'}}];
 await api('write',{id:aid,kind:'edits',rev:0,data:edits},a);
 await api('write',{id:aid,kind:'layout',rev:0,data:['left',18,{title:'보낼 제목',author:'작성자',contents:'목차'}]},a);
 const send={action:'directSend',requestId:'request-one',paper:aid,reviewer:bid,revision:1,layoutRev:1};
 await api('course',send,null,401);await api('course',send,teacher,403);await api('course',send,b,400);
 await api('course',{...send,reviewer:aid},a,400);await api('course',{...send,reviewer:oid},a,400);
 await api('course',{...send,revision:0},a,409);await api('course',{...send,layoutRev:0},a,409);
 const result=await api('course',send,a);assert.equal(result.id,'request-one');
 assert.equal((await api('course',send,a)).id,result.id);
 assert.equal((await api('course',{...send,requestId:'duplicate'},a)).id,result.id);
 await api('course',{...send,reviewer:aid,paper:bid},b,409);
 const list=await api('course',{action:'directList'},a);assert.equal(list.requests.length,1);assert.equal(list.members.length,2);assert.ok(list.members.every(m=>Object.keys(m).sort().join(',')==='id,name'));assert.ok(!('snapshot' in list.requests[0]));
 assert.equal((await api('course',{action:'directList'},c)).requests.length,0);assert.equal((await api('course',{action:'directList'},outsider)).requests.length,0);
 const read={action:'directRead',id:result.id};await api('course',read,c,404);await api('course',read,outsider,404);
 const sent=await api('course',read,b);assert.equal(sent.snapshot.text,'원고 본문〔1〕');assert.equal(sent.snapshot.layout[2].title,'보낼 제목');assert.equal(sent.snapshot.notes[1],'출처');
 edits.push({at:0,del:0,add:'수정 '});await api('write',{id:aid,kind:'edits',rev:1,data:edits},a);assert.equal((await api('course',read,b)).snapshot.text,sent.snapshot.text);
 const review={action:'directSave',id:result.id,quote:'원고',feedback:'구체적인 장면을 더 써 주세요.',rev:0};
 await api('course',review,a,403);await api('course',review,teacher,403);await api('course',{...review,quote:'없는 구절'},b,400);await api('course',{...review,feedback:''},b,400);
 assert.equal((await api('course',review,b)).rev,1);await api('course',review,b,409);assert.equal((await api('course',read,a)).feedback,review.feedback);assert.ok((await api('course',read,teacher)).completed);
 await api('course',{action:'directCancel',id:result.id},a,409);
 const next=await api('course',{...send,revision:2,requestId:'next'},a);await api('course',{action:'directCancel',id:next.id},b,403);await api('course',{action:'directCancel',id:next.id},a);
 await api('course',{action:'directRead',id:next.id},b,410);await api('course',{...review,id:next.id},b,410);assert.equal((await api('course',read,a)).snapshot.text,sent.snapshot.text);
 const resend=await api('course',{...send,revision:2,requestId:'resend'},a);assert.notEqual(resend.id,next.id);
 await api('course',{action:'trashMove',id:aid},a);await api('course',{...send,revision:2,requestId:'trash'},a,410);assert.equal((await api('course',{action:'directRead',id:resend.id},b)).snapshot.text,'수정 원고 본문〔1〕');
 console.log('PASS '+label+' direct peer: scope, recipient validation, immutable snapshot, metadata/notes, duplicate prevention, revision conflict, completion, cancel/revoke, trash');
}
await suite((url,options)=>worker.fetch(new Request('https://test'+url,options),{DB}),'Worker');
sqlite.close();
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'munjang-course-'));
const server=spawn(process.execPath,['source/server.cjs'],{env:{...process.env,STUDIO_DATA:dir,PORT:'0'},stdio:['ignore','pipe','pipe']});
try{
 const base=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Local server startup timeout')),10000);server.stdout.on('data',b=>{const m=String(b).match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0])}});server.on('exit',()=>{clearTimeout(timer);reject(Error('Local server exited'))});});
 await suite((url,options)=>fetch(base+url,options),'Local server');
}finally{server.kill();}

const {default:vm}=await import('node:vm');
const demoCode=fs.readFileSync('source/direct-peer.js','utf8').split('function demoDirectPeer(')[1];
const context=vm.createContext({sessionStorage:{setItem(){}},structuredClone,revisionText:(events)=>events.reduce((text,e)=>text.slice(0,e.at)+e.add+text.slice(e.at+e.del),'')});
vm.runInContext('function demoDirectPeer('+demoCode,context);
const d={members:['d0','d1','d2'].map(id=>({id,owner:id,name:id+' · 원고'})),docs:['d0','d1','d2'].map(id=>({id,kind:'edits',rev:1,data:[{at:0,del:0,add:'체험 문장'}]}))};
const demo=(x,admin=false)=>context.demoDirectPeer(x,d,admin);
assert.equal(demo({action:'directList'}).requests.length,2);
const incoming=demo({action:'directRead',id:'demo-direct-d1'});assert.equal(incoming.snapshot.text,'체험 문장');
assert.equal(demo({action:'directSave',id:incoming.id,quote:'체험',feedback:'좋은 장면',rev:0}).rev,1);
assert.throws(()=>demo({action:'directSave',id:incoming.id,quote:'',feedback:'다시',rev:0}));
const sent=demo({action:'directSend',requestId:'demo-new',paper:'d0',reviewer:'d1',revision:1,layoutRev:0});
assert.equal(demo({action:'directSend',requestId:'demo-duplicate',paper:'d0',reviewer:'d1',revision:1,layoutRev:0}).id,sent.id);
demo({action:'directCancel',id:sent.id});assert.ok(demo({action:'directRead',id:sent.id}).canceled);
assert.equal(demo({action:'directList'},true).requests.length,3);
console.log('PASS Demo direct peer: seeded incoming/outgoing, save, stale revision, send deduplication, cancel, teacher overview');
