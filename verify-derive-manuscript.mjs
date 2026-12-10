import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import worker from './source/worker.mjs';
const sqlite=new DatabaseSync(':memory:');
const DB={prepare(q){let p=[];return {bind(...a){p=a;return this},async first(){return sqlite.prepare(q).get(...p)||null},async all(){return {results:sqlite.prepare(q).all(...p)}},async run(){const r=sqlite.prepare(q).run(...p);return {meta:{changes:r.changes}}}}},async batch(items){sqlite.exec('BEGIN');try{const out=[];for(const s of items)out.push(await s.run());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}}};
async function suite(fetcher,label){
 async function api(route,data,token,status=200){const r=await fetcher('/api/'+route,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})});const value=await r.json();assert.equal(r.status,status,JSON.stringify(value));return value;}
 const teacher=(await api('login',{action:'create',title:'derive-test',pass:'1234'})).token;
 const otherTeacher=(await api('login',{action:'create',title:'elsewhere',pass:'1234'})).token;
 const login=name=>api('login',{action:'student',room:'derive-test',name,pass:'1234'});
 const student=(await login('A')).token,second=(await login('B')).token,id=(await api('state',null,student)).id;
 const events=[{at:0,del:0,add:'직접 쓴 문장 ',kind:'입력',time:1},{at:8,del:0,add:'붙인 문장',kind:'붙여넣기',time:2},{at:9,del:1,add:'수정',kind:'입력',time:3},{at:14,del:0,add:'〔1〕',kind:'각주',note:{id:1,text:'출처'},time:4}];
 const layout=['center',22,{title:'초고',author:'작성자',contents:'1. 시작'}];
 await api('write',{id,kind:'edits',rev:0,data:events},student);await api('write',{id,kind:'layout',rev:0,data:layout},student);await api('write',{id,kind:'comments',rev:0,data:[{text:'교수 의견'}]},teacher);
 const request={action:'deriveManuscript',source:id,title:'두 번째 글',revision:1,layoutRev:1,requestId:'derive-test-0001'};
 await api('course',request,null,401);await api('course',request,teacher,403);await api('course',request,otherTeacher,403);await api('course',request,second,403);
 await api('course',{...request,revision:2},student,409);assert.equal((await api('state',null,student)).members.length,1);
 await api('course',{...request,layoutRev:0},student,409);await api('course',{...request,title:''},student,400);
 const result=await api('course',request,student),again=await api('course',request,student);assert.equal(result.paper,again.paper);
 await api('course',{...request,title:'다른 요청'},student,409);
 const after=await api('state',null,student),copied=after.docs.filter(d=>d.id===result.paper);assert.equal(after.members.length,2);assert.deepEqual(copied.map(d=>d.kind).sort(),['edits','layout']);
 const edits=copied.find(d=>d.kind==='edits'),format=copied.find(d=>d.kind==='layout');assert.deepEqual(edits.data.slice(0,-1),events);assert.equal(edits.data.at(-1).kind,'이전 원고에서 시작');assert.equal(edits.data.at(-1).source,id);assert.equal(format.data[2].title,'두 번째 글');assert.equal(format.data[2].author,'작성자');assert.equal(format.data[2].contents,'1. 시작');assert.equal(format.data[0],'center');
 const text=es=>es.reduce((v,e)=>v.slice(0,e.at)+e.add+v.slice(e.at+e.del),'');assert.equal(text(edits.data),text(events));
 await api('write',{id:result.paper,kind:'edits',rev:1,data:[...edits.data,{at:0,del:0,add:'새 글 ',kind:'입력'}]},student);
 const final=await api('state',null,student);assert.deepEqual(final.docs.find(d=>d.id===id&&d.kind==='edits').data,events);assert.deepEqual(final.docs.find(d=>d.id===id&&d.kind==='layout').data,layout);
 assert.ok((await api('state',null,second)).docs.every(d=>d.id!==result.paper));
 const blank=(await api('paper',{title:'서식 없는 원고'},student)).id;await api('write',{id:blank,kind:'edits',rev:0,data:[{at:0,del:0,add:'직접 작성',kind:'입력'}]},student);
 const noLayout=await api('course',{...request,source:blank,layoutRev:0,requestId:'derive-test-0002'},student);const defaultLayout=(await api('state',null,student)).docs.find(d=>d.id===noLayout.paper&&d.kind==='layout').data;assert.equal(defaultLayout[0],'left');assert.equal(defaultLayout[1],18);assert.equal(defaultLayout[2].title,request.title);
 await api('course',{action:'trashMove',id},student);await api('course',{...request,requestId:'derive-test-0003'},student,410);
 assert.equal((await api('course',{},student)).links.length,0);assert.equal((await api('course',{action:'directList'},student)).requests.length,0);
 const restored=(await login('A')).token;assert.equal((await api('state',null,restored)).members.length,4);
 console.log('PASS '+label+' derive manuscript: ownership, saved revisions, idempotency, exact history/notes/layout, isolated subsequent edits, no feedback/sharing/submissions, no-layout source, trash and re-login');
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
const ctx=vm.createContext({structuredClone,Date,sessionStorage:{setItem(){}},Map});
vm.runInContext(fs.readFileSync('source/provenance.js','utf8'),ctx);
vm.runInContext('function demoDeriveManuscript('+fs.readFileSync('source/derive-manuscript.js','utf8').split('function demoDeriveManuscript(')[1],ctx);
const events=[{at:0,del:0,add:'직접 쓴 문장 ',kind:'입력'},{at:8,del:0,add:'붙인 문장',kind:'붙여넣기'},{at:9,del:1,add:'고친',kind:'입력'}],d={members:[{id:'d0',owner:'d0',name:'가 · 초고'}],docs:[{id:'d0',kind:'edits',rev:1,data:events},{id:'d0',kind:'layout',rev:1,data:['left',18,{title:'초고',author:'가',contents:'목차'}]}]};
const request={source:'d0',title:'다음 글',revision:1,layoutRev:1,requestId:'demo-derived-001'};
const result=ctx.demoDeriveManuscript(request,d,false);assert.equal(ctx.demoDeriveManuscript(request,d,false).paper,result.paper);assert.equal(d.members.length,2);
const copied=d.docs.find(v=>v.id===result.paper&&v.kind==='edits').data;
const marks=es=>es.reduce((s,e)=>ctx.advanceProvenance(s,e),{marks:[],pending:null}).marks;
assert.deepEqual([...marks(copied)],[...marks(events)]);assert.ok(marks(copied).includes(0));assert.ok(marks(copied).includes(-1));assert.ok(marks(copied).includes(-2));assert.deepEqual(d.docs[0].data,events);
assert.throws(()=>ctx.demoDeriveManuscript(request,d,true));assert.equal(copied.at(-1).source,'d0');console.log('PASS demo derivation: exact red/purple/normal provenance, source retained, idempotent create and teacher restriction');
