// Run with jsdom 26 on NODE_PATH.
const {JSDOM}=require('jsdom'),fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('source/editor.html','utf8');
const guard=fs.readFileSync('source/exit-guard.js','utf8').trim();
assert(html.includes(guard));
const pause=()=>new Promise(resolve=>setTimeout(resolve,80));
async function check(role,demo){
 const events=[];
 const dom=new JSDOM('<button id="role">나가기</button><textarea id="body"></textarea>',{url:'https://test/editor',runScripts:'outside-only'});
 const w=dom.window,$=id=>w.document.getElementById(id);
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 w.sessionStorage.setItem('roomSession','fixture');
 const queue=new Map([['draft','abc']]);let fail=true;
 Object.assign(w,{$,teacher:role==='teacher',demoMode:demo,queue,unconfirmedWrites:new Map(),working:false,feedbackSending:false,composing:false,
 tick:async opts=>{assert(opts.writeOnly);events.push('save');if(!fail)queue.clear()},
 api:async name=>events.push(name),login:()=>events.push('login')});
 w.eval(guard.replace("location.replace('/')","login()"));
 const field=$('body');field.value='입력 중인 원고';field.focus();field.setSelectionRange(2,5);
 const size=w.history.length;
 for(let i=0;i<3;i++){
  w.history.back();await pause();
  assert($('exitClassroom').open);assert.equal($('exitTitle').textContent,'정말로 나가시겠습니까?');
  assert.equal(w.document.activeElement,$('stayHere'));assert.equal(w.history.length,size);
  $('stayHere').click();assert(!$('exitClassroom').open);
  assert.equal(field.value,'입력 중인 원고');assert.equal(field.selectionStart,2);assert.equal(field.selectionEnd,5);
  assert.equal(w.document.activeElement,field);assert.equal(events.length,0);
 }
 $('role').click();assert($('exitClassroom').open);await $('leaveHere').onclick();
 assert.deepEqual(events,['save']);assert($('exitClassroom').open);assert(!$('stayHere').disabled);
 assert.equal(w.sessionStorage.getItem('roomSession'),'fixture');
 fail=false;await $('leaveHere').onclick();await pause();
 assert.deepEqual(events,['save','save',...(demo?[]:['logout']),'login']);
 assert.equal(w.sessionStorage.getItem('roomSession'),demo?'fixture':null);
 w.close();
}
(async()=>{for(const demo of [true,false])for(const role of ['student','teacher'])await check(role,demo);
console.log('PASS exit confirmation: repeated Back, cancel, selection, blocked save, retry, teacher/student, demo and logout')})().catch(e=>{console.error(e);process.exitCode=1});
