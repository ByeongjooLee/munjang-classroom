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
 async function api(route,data,token,status=200){const r=await fetcher('/api/'+route,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})});const v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v;}
 const teacher=(await api('login',{action:'create',title:'multi-test',pass:'1234'})).token;
 const login=async name=>(await api('login',{action:'student',room:'multi-test',name,pass:'1234'})).token;
 const a=await login('A'),b=await login('B'),outsider=await login('C');const aid=(await api('state',null,a)).id,bid=(await api('state',null,b)).id;
 const text='첫 문장. 두 번째 문장. 첫 문장.';
 for(const [id,token] of [[aid,a],[bid,b]])await api('write',{id,kind:'edits',rev:0,data:[{at:0,del:0,add:text}]},token);
 const id=(await api('course',{action:'directSend',paper:aid,reviewer:bid,revision:1,layoutRev:0,requestId:'multi-request'},a)).id;
 await api('course',{action:'directSave',id,quote:'첫 문장.',feedback:'기존 의견',rev:0},b);
 assert.equal((await api('course',{action:'directRead',id},a)).items[0].feedback,'기존 의견');
 const items=[{id:'one',quote:'첫 문장.',feedback:'첫 코멘트',start:0,end:5},{id:'two',quote:'첫 문장.',feedback:'뒤쪽 문장 의견',start:text.lastIndexOf('첫 문장.'),end:text.length},{id:'all',quote:'',feedback:'전체 의견'}];
 const save={action:'directSave',id,items,rev:1};await api('course',save,a,403);await api('course',save,outsider,404);await api('course',{...save,items:[{...items[0],end:4}]},b,400);await api('course',{...save,items:[{...items[0],feedback:''}]},b,400);await api('course',{...save,items:Array.from({length:31},(_,i)=>({...items[2],id:String(i)}))},b,400);
 await api('course',save,b);assert.deepEqual((await api('course',{action:'directRead',id},a)).items,items);assert.deepEqual((await api('course',{action:'directRead',id},teacher)).items,items);
 await api('course',{action:'directSave',id,quote:'',feedback:'old tab',rev:2},b,409);await api('course',save,b,409);
 await api('course',{...save,rev:2,items:[{...items[1],feedback:'수정 의견'}]},b);assert.equal((await api('course',{action:'directRead',id},a)).items.length,1);assert.equal((await api('course',{action:'directNotifications'},a)).items[0].version,3);
 const assignment=(await api('course',{action:'create',title:'과제',prompt:'글쓰기'},teacher)).id;
 for(const [token,paper,requestId] of [[a,aid,'asub'],[b,bid,'bsub']]){await api('course',{action:'start',assignment,targetPaper:paper},token);await api('course',{action:'submit',assignment,kind:'draft',revision:1,requestId},token);}
 await api('course',{action:'peerAssign',assignment},teacher);const task=(await api('course',{},b)).peer.tasks.find(t=>t.owner===aid);
 await api('course',{action:'peerSave',assignment,submission:task.submission,quote:'',feedback:'기존 과제 의견'},b);
 assert.equal((await api('course',{action:'peerRead',assignment,submission:task.submission},b)).review.items[0].feedback,'기존 과제 의견');
 await api('course',{action:'peerSave',assignment,submission:task.submission,items},b);
 assert.deepEqual((await api('course',{action:'peerRead',assignment,submission:task.submission},b)).review.items,items);
 assert.deepEqual((await api('course',{},a)).peer.received.find(t=>t.reviewer===bid).items,items);
 await api('course',{action:'peerSave',assignment,submission:task.submission,feedback:'old tab',quote:''},b,409);
 await api('share',{paper:aid,enabled:true},a);
 const sharedPaper=await api('peer',{target:aid},b);assert.equal(sharedPaper.step,1);
 await api('peerfeedback',{target:aid,quote:'첫 문장.',text:'공유 의견',step:1,start:text.lastIndexOf('첫 문장.')},b);
 const sources={action:'reflectionSources',paper:aid};
 await api('course',sources,b,403);
 for(const token of [a,teacher]){
  const received=await api('course',sources,token);
  assert.equal(received.shared[0].start,text.lastIndexOf('첫 문장.'));assert.equal(received.shared[0].quote,'첫 문장.');
  assert.equal(received.direct.length,1);assert.equal(received.direct[0].step,1);
  assert.equal(received.assigned.length,1);assert.equal(received.assigned[0].step,1);
  assert.equal(JSON.parse(received.assigned[0].feedback).items.length,3);
 }
 const response={id:aid,kind:'responses',rev:0,data:[{id:'a'.repeat(64),status:'일부 반영',note:'첫 문장 수정',step:1,from:1,at:100,time:0,start:0,end:5}]};
 await api('write',response,b,403);await api('write',response,teacher,403);
 await api('write',{...response,data:[{...response.data[0],end:3000}]},a,400);
 await api('write',response,a);
 for(const token of [teacher,await login('A')])assert.deepEqual((await api('state',null,token)).docs.find(v=>v.kind==='responses').data,response.data);
 assert.equal((await api('state',null,b)).docs.some(v=>v.kind==='responses'),false);
 console.log('PASS '+label+' reflection sources, persistence and access');
 console.log('PASS '+label+' multiple peer comments: legacy preservation, exact duplicate-text anchors, author/teacher views, edit/remove, validation, stale/old-client protection and assignment feedback');
}
await suite((url,options)=>worker.fetch(new Request('https://test'+url,options),{DB}),'Worker');
sqlite.close();
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'munjang-course-'));
const server=spawn(process.execPath,['source/server.cjs'],{env:{...process.env,STUDIO_DATA:dir,PORT:'0'},stdio:['ignore','pipe','pipe']});
try{
 const base=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Local server startup timeout')),10000);server.stdout.on('data',b=>{const m=String(b).match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0])}});server.on('exit',()=>{clearTimeout(timer);reject(Error('Local server exited'))});});
 await suite((url,options)=>fetch(base+url,options),'Local server');
}finally{server.kill();}
