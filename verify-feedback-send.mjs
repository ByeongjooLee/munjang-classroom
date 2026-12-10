import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const elements=new Map();function el(id){if(!elements.has(id))elements.set(id,{value:'',textContent:'',setAttribute(){},after(){},addEventListener(t,fn){this[t]=fn}});return elements.get(id)}
const saved=new Map(),queue=new Map();let comments=[],fail=false,writes=0;
const c=vm.createContext({document:{createElement:()=>el('status')},$:el,teacher:true,locked:false,state:{room:'room'},seat:{value:'paper'},body:{value:'학생 원고',selectionStart:0,selectionEnd:2},working:false,queue,key:()=> 'paper/comments',get:()=>comments,crypto,setTimeout,Date,sessionStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},memoComments(){},put:(kind,data)=>{comments=data;queue.set('paper/comments',data);writes++;return true},tick:async()=>{if(!fail)queue.clear()}});
vm.runInContext(fs.readFileSync('source/feedback-send.js','utf8'),c);
el('msg').value='의견 하나';el('msg').input();assert.equal(saved.size,1);await el('send').onclick();assert.equal(el('msg').value,'');assert.equal(saved.size,0);assert.equal(comments.length,1);assert.equal(comments[0].anchor,'학생');assert.equal(writes,1);
fail=true;el('msg').value='실패 시 보존';el('msg').input();await el('send').onclick();assert.equal(el('msg').value,'실패 시 보존');assert.equal(saved.size,1);assert.equal(comments.length,2);assert.ok(el('status').textContent.includes('보관'));
fail=false;await el('send').onclick();assert.equal(comments.length,2);assert.equal(writes,2);assert.equal(el('msg').value,'');assert.equal(saved.size,0);
c.locked=true;el('msg').value='충돌 보존';await el('send').onclick();assert.equal(el('msg').value,'충돌 보존');assert.equal(comments.length,2);
c.locked=false;el('msg').input();el('msg').value='';c.restoreFeedbackDraft();assert.equal(el('msg').value,'충돌 보존');
console.log('PASS: confirmed send clears draft, failure retains text, retry avoids duplicate, lock preserves text, draft restored');
