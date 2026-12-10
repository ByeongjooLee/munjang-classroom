import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import worker from './source/worker.mjs';
const sqlite = new DatabaseSync(':memory:');
const DB = {prepare(q){let p=[]; return {bind(...a){p=a;return this},async first(){return sqlite.prepare(q).get(...p)},async all(){return {results:sqlite.prepare(q).all(...p)}},async run(){return sqlite.prepare(q).run(...p)}}},async batch(items){return Promise.all(items.map(s=>s.run()))}};
async function call(path,data,token){const r=await worker.fetch(new Request('https://test/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)}),{DB});return {status:r.status,data:await r.json()}}
const login=await call('login',{action:'create',title:'test-a',pass:'test-only'});assert.equal(login.status,200);
const token=login.data.token;
let r=await call('feedbackbank',{action:'add',text:'근거를 보충하세요.'},token);assert.equal(r.status,200);assert.equal(r.data.length,1);const id=r.data[0].id;
r=await call('feedbackbank',{action:'add',text:'근거를 보충하세요.'},token);assert.equal(r.data.length,1);
const again=await call('login',{action:'admin',room:'test-a',pass:'test-only'});r=await call('feedbackbank',{},again.data.token);assert.equal(r.data[0].id,id);
const other=await call('login',{action:'create',title:'test-b',pass:'test-only'});r=await call('feedbackbank',{},other.data.token);assert.equal(r.data.length,0);
r=await call('feedbackbank',{action:'remove',id},other.data.token);assert.equal(r.data.length,0);
const student=await call('login',{action:'student',room:'test-a',name:'test-student',pass:'1234'});r=await call('feedbackbank',{},student.data.token);assert.equal(r.status,403);
r=await call('feedbackbank',{},token);assert.equal(r.data.length,1);
r=await call('feedbackbank',{action:'remove',id},token);assert.equal(r.data.length,0);
sqlite.close();console.log('PASS: feedback CRUD, deduplication, re-login, room isolation, student denial');
