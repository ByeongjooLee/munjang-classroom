// Optional client integration test. Requires jsdom 26 on NODE_PATH.
const {JSDOM}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('source/editor.html','utf8'),pause=()=>new Promise(resolve=>setTimeout(resolve,100));
const key='munjang-example-v3';
function render(role,data){
 const dom=new JSDOM(html,{url:'https://localhost/editor?demo='+role,runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
 Object.assign(w,{TextEncoder,TextDecoder,Blob,DecompressionStream,structuredClone,ResizeObserver:class{observe(){}},scrollTo(){},confirm(){return true}});
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false};
 if(data)w.sessionStorage.setItem(key,data);
 }});
 return dom.window;
}
(async()=>{
let w=render('teacher');await pause();
const find=sel=>w.document.querySelector(sel);
const click=async text=>{let el=[...w.document.querySelectorAll('button')].find(b=>b.textContent===text);assert(el,text);el.click();await pause()};
const change=async role=>{const data=w.sessionStorage.getItem(key);w.close();w=render(role,data);await pause()};
const expected='첫 질문\n근거  |  [[답변]]';
// Minimal deflated fixtures containing a question and one empty table cell.
const fixtures={'docx': 'UEsDBBQAAAAIABRmj10UWaTtawAAAMgAAAARAAAAd29yZC9kb2N1bWVudC54bWyzKbdKyU8uzU3NK1GoyM3JK7Yqt1UqLcqzKleysym3SspPqQTRBSCiCESU2L3ZtFrhzfKO12t22OiD+CCyCEyCVZUk5YApiOpkdN2vtu95tXEDFp36MNVQPfpwIX2IafpQs/VhztJHuN0OAFBLAQIUABQAAAAIABRmj10UWaTtawAAAMgAAAARAAAAAAAAAAAAAACAAQAAAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAQABAD8AAACaAAAAAAA=', 'hwpx': 'UEsDBBQAAAAIABRmj12bnRl6bAAAAPsAAAAVAAAAQ29udGVudHMvc2VjdGlvbjAueG1ssylWqMjNySu2yiiwVSotygPSSnY2GQVWBWCyqDQPTJfYvdm0WuHN8o7Xa3bY6IMFwBRYXh+uHE1TUg6ELoJQyWCquDTJJ7O4BKslr7bvebVxAy4L9JF16yNMhFIF+ghRfai1+jBnYJhVbAcAUEsBAhQAFAAAAAgAFGaPXZudGXpsAAAA+wAAABUAAAAAAAAAAAAAAIABAAAAAENvbnRlbnRzL3NlY3Rpb24wLnhtbFBLBQYAAAAAAQABAEMAAACfAAAAAAA='};
for(const ext of ['docx','hwpx','txt']){
 const f=ext==='txt'?Buffer.from(expected):Buffer.from(fixtures[ext],'base64');
 const file=new File([f],'test.'+ext);
 assert.equal(await w.readTemplateFile(file),expected);
}
await assert.rejects(w.readTemplateFile(new File(['broken'],'test.docx')));
await assert.rejects(w.readTemplateFile(new File(['x'.repeat(20001)],'test.txt')));
console.log('PASS DOCX HWPX TXT');
await click('과제·제출');
const upload=find('.templateUpload input');
Object.defineProperty(upload,'files',{value:[new File([Buffer.from(fixtures.docx,'base64')],'test.docx')]});
await upload.onchange();
assert.equal(find('.templateUpload textarea').value,expected);
await click('과제 배포');
await change('student');await click('과제·제출');await click('양식으로 시작');
let field=find('#body');assert.equal(field.value,expected);assert.equal(field.value.slice(field.selectionStart,field.selectionEnd),'[[답변]]');
field.setRangeText('나의 주장');field.dispatchEvent(new w.Event('input'));await w.tick();await pause();
assert.equal(find('#ink .source-template').textContent,'첫 질문\n근거  |  ');assert.equal(find('#ink .source-normal').textContent,'나의 주장');assert.match(find('#templateProgress').textContent,/양식 제외 5자/);
await change('teacher');await click('과제·제출');await click('입력 과정 보기');
assert.equal(find('#body').value,expected.replace('[[답변]]','나의 주장'));
await click('원본과 비교');assert(find('.templateDiff ins'));find('.templateDiff').close();
await click('입력 과정 재생');assert.equal(find('#body').value,expected);
await click('최신 원고');assert.match(find('#body').value,/나의 주장/);
console.log('PASS demo upload, distribution, answer selection, editing, teacher diff and replay');w.close();process.exit(0)
})().catch(e=>{console.error(e.stack.slice(0,580));process.exit(1)});
