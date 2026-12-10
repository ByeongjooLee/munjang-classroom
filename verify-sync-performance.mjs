import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const c=vm.createContext({});vm.runInContext(fs.readFileSync('source/provenance.js','utf8'),c);
let a={marks:[],pending:null},b={marks:[],pending:null},seed=42;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
for(let i=0;i<10000;i++){const at=random(a.marks.length+1),del=Math.min(random(8),a.marks.length-at),add='가'.repeat(random(10));const e={at,del,add,kind:i%7===0?'붙여넣기':'입력'};a=c.advanceProvenance(a,e);b=c.advanceProvenance(b,e,true);assert.equal(JSON.stringify(a),JSON.stringify(b));}
const events=Array.from({length:11370},(_,i)=>({at:i,del:0,add:'가',kind:i===0?'붙여넣기':'입력'}));
let start=performance.now();for(let i=0;i<35;i++){let state={marks:[],pending:null};for(const e of events)state=c.advanceProvenance(state,e,true);}console.log('PASS: 10,000 edit equivalence; 35 × 11,370 synthetic edits processed in '+Math.round(performance.now()-start)+' ms');
