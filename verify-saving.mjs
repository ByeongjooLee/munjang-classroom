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
 async function api(route,data,token,status=200){const r=await fetcher('/api/'+route,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})});const value=await r.json();assert.equal(r.status,status,JSON.stringify(value));return value;}
 const teacher=(await api('login',{action:'create',title:'save-test',pass:'1234'})).token;
 const student=(await api('login',{action:'student',room:'save-test',name:'A',pass:'1234'})).token;
 const id=(await api('state',null,student)).id;
 const a={id,kind:'edits',rev:0,dataJson:JSON.stringify([{at:0,del:0,add:'저장 A',kind:'입력'}])};
 assert.equal((await api('write',a,student)).rev,1);assert.equal((await api('write',a,student)).rev,1);
 assert.equal((await api('write',{...a,rev:1},student)).rev,1);
 const b={...a,dataJson:JSON.stringify([{at:0,del:0,add:'저장 B',kind:'입력'}])};await api('write',b,student,409);assert.equal((await api('write',{...b,rev:1},student)).rev,2);
 await api('write',a,student,409);assert.equal((await api('state',null,student)).docs.find(d=>d.kind==='edits').data[0].add,'저장 B');
 await api('write',{id,kind:'comments',rev:0,data:[]},student,403);
 const proof={id,kind:'proof',rev:0,data:[{bases:[{count:1,time:123,at:456},{count:2,time:234,at:567}],checks:[true,false,true,false],updated:600}]};
 const other=(await api('login',{action:'student',room:'save-test',name:'B',pass:'1234'})).token;
 await api('write',proof,other,403);await api('write',proof,teacher,403);
 await api('write',{...proof,data:[{...proof.data[0],checks:[true]}]},student,400);
 await api('write',{...proof,dataJson:JSON.stringify(proof.data)},student);
 const again=(await api('login',{action:'student',room:'save-test',name:'A',pass:'1234'})).token;
 const readProof=async token=>(await api('state',{known:[],after:0},token)).docs.filter(d=>d.kind==='proof');
 for(const token of [again,teacher])assert.deepEqual((await readProof(token)).map(d=>d.data),[proof.data]);
 assert.equal((await readProof(other)).length,0);
 const secondPaper=(await api('paper',{title:'두 번째 원고'},again)).id;
 const otherData=[{checks:[false,false,false,true],updated:700,bases:[]}];
 await api('write',{...proof,id:secondPaper,data:otherData},again);
 assert.deepEqual((await readProof(teacher)).find(d=>d.id===id).data,proof.data);
 assert.deepEqual((await readProof(again)).find(d=>d.id===secondPaper).data,otherData);
 await api('write',{...proof,data:otherData},again,409);
 console.log('PASS '+label+' proof: re-login, teacher read-only, student isolation, validation, separate papers and conflict');
 const c={id,kind:'comments',rev:0,data:[{text:'첨삭 의견'}]};assert.equal((await api('write',c,teacher)).rev,1);assert.equal((await api('write',c,teacher)).rev,1);
 const race=await Promise.all(['C','D'].map(add=>fetcher('/api/write',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+student},body:JSON.stringify({...a,rev:2,dataJson:JSON.stringify([{at:0,del:0,add}])})})));assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
 console.log('PASS '+label+' saving: response-loss retries, unchanged writes, actual conflict protection, concurrent writes and feedback retry');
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
const html=fs.readFileSync('source/editor.html','utf8'),chunk=html.slice(html.indexOf('const unconfirmedWrites='),html.indexOf('window.onbeforeunload='));
let stored=null,revision=0,lost=true;const calls=[],queue=new Map(),cache=new Map(),net={};
const make=value=>({id:'p',kind:'edits',data:JSON.stringify([{at:0,del:0,add:value}])});
const first=make('A');queue.set('p/edits',first);cache.set('p/edits',{rev:0,data:JSON.parse(first.data)});
const ctx=vm.createContext({Map,working:false,locked:false,composing:false,demoMode:false,queue,cache,$:()=>net,updateFeedbackDelivery(){},syncSucceeded(){},syncFailed(){},api:async(_,x)=>{calls.push(x);if(x.rev===revision){stored=x.dataJson;revision++;if(lost){lost=false;throw Error('response lost');}}else assert.equal(x.dataJson,stored);return {rev:revision};}});
vm.runInContext(chunk,ctx);await ctx.tick({writeOnly:true});assert.equal(queue.size,1);
const second=make('AB');queue.set('p/edits',second);cache.get('p/edits').data=JSON.parse(second.data);
await ctx.tick({writeOnly:true});assert.equal(calls[1].dataJson,first.data);assert.equal(calls[1].rev,0);assert.equal(queue.get('p/edits'),second);
await ctx.tick({writeOnly:true});assert.equal(stored,second.data);assert.equal(revision,2);assert.equal(queue.size,0);
const scheduler=fs.readFileSync('source/sync-scheduler.js','utf8');vm.runInContext(scheduler.slice(scheduler.indexOf('function automaticSyncDecision'),scheduler.indexOf('async function automaticSync')),ctx);
const state={now:10000,hasState:true,hidden:false,pending:false,lastInput:10000,firstPending:10000,nextWrite:0,nextRead:30000};
assert.equal(ctx.automaticSyncDecision(state),'idle');assert.equal(ctx.automaticSyncDecision({...state,hidden:true,nextRead:0}),'idle');assert.equal(ctx.automaticSyncDecision({...state,pending:true,hidden:true}),'write');assert.equal(ctx.automaticSyncDecision({...state,pending:true,lastInput:8000}),'write');assert.equal(ctx.automaticSyncDecision({...state,pending:true,firstPending:1000}),'write');
assert.ok(html.includes('{paper:seat.value||undefined,...data}'));console.log('PASS client: retained in-flight save before newer input, no dropped edits, hidden-tab read suppression, bounded autosave and explicit target preservation');
