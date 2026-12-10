import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync('source/editor.html','utf8');
const between=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
let writes=0,correctionRenders=0,value='앞 문장 첨삭 구절 뒷 문장';
const body={selectionStart:5,selectionEnd:10,selectionDirection:'backward',scrollTop:60,scrollLeft:0,
 get value(){return value},set value(v){writes++;value=v;this.selectionStart=this.selectionEnd=v.length},
 setSelectionRange(a,b,d){this.selectionStart=a;this.selectionEnd=b;this.selectionDirection=d}};
const c=vm.createContext({body,seat:{value:'p'},syncManuscriptDetails:()=>{},composing:false,loadedPaper:'p',history:[],pos:null,provenance:[],provenancePending:null,before:null,draft:'',notes:{},teacher:false,
 get:kind=>kind==='edits'?c.history:kind==='correction'?[{}]:[],put:()=>true,showCorrection:()=>correctionRenders++,applyFormat:()=>{},draw:()=>{}});
vm.runInContext(fs.readFileSync('source/provenance.js','utf8'),c);
vm.runInContext(between('function apply(e){','function applyFormat()'),c);
vm.runInContext(between('function load(){','function paint(){'),c);
c.history=[{at:0,del:0,add:value,kind:'입력'}];
c.load();assert.equal(writes,0);assert.equal(body.selectionStart,5);assert.equal(body.selectionEnd,10);
c.history.push({at:value.length,del:0,add:' 추가',kind:'입력'});c.load();assert.equal(writes,1);assert.equal(body.selectionStart,5);assert.equal(body.selectionEnd,10);assert.equal(body.selectionDirection,'backward');assert.equal(body.scrollTop,60);
c.composing=true;const old=value;c.history.push({at:0,del:0,add:'서버 ',kind:'입력'});c.load();assert.equal(value,old);assert.equal(writes,1);
c.history.pop();
// Korean composition replacing a marked phrase, then repeated Backspace.
const prefix='앞 문장 ',suffix=' 뒷 문장 추가';
for(const next of [prefix+suffix,prefix+'ㅅ'+suffix,prefix+'새'+suffix,prefix+'새 글'+suffix,prefix+'새 '+suffix,prefix+'새'+suffix]){
 body.value=next;c.before=null;c.record('한글 조합');assert.equal(c.draft,next);
 let rebuilt='';for(const e of c.history)rebuilt=rebuilt.slice(0,e.at)+e.add+rebuilt.slice(e.at+e.del);assert.equal(rebuilt,next);
}
const rendered=correctionRenders;c.composing=false;c.record('한글 조합');assert.equal(correctionRenders,rendered);
assert.ok(html.includes("if(composing)return;const first=!state"));
assert.ok(html.includes("(cache.get(k)?.rev??-1)>=d.rev"));
console.log('PASS: student selection/scroll preservation, unchanged value not reassigned, IME load guard, Korean replacement/deletion history');
