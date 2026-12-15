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
const xml='<w:document xmlns:w="urn:w"><w:body><w:tbl><w:tblGrid><w:gridCol w:w="1200"/><w:gridCol w:w="2400"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/><w:shd w:fill="BBDDEE"/></w:tcPr><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="30"/><w:color w:val="224488"/></w:rPr><w:t>수업 활동지</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>질문</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc></w:tr><w:tr><w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl></w:body></w:document>';
const out={},testPage=w.document.createElement('div');
await w.readTemplateFile(new File([w.zipText({'word/document.xml':xml})],'demo.docx'),out);
w.renderSheet(testPage,out.blocks,{answers:['사과','배']});
assert.equal(testPage.querySelector('td').colSpan,2);
assert.equal(testPage.querySelector('td').style.backgroundColor,'rgb(187, 221, 238)');
assert.equal(testPage.querySelector('span').style.fontWeight,'bold');
assert.equal(testPage.querySelector('span').style.fontSize,'20px');
assert.equal(testPage.querySelector('span').style.color,'rgb(34, 68, 136)');
assert.equal(testPage.querySelector('.sheetLine').style.textAlign,'center');
assert.equal(testPage.querySelector('tr:nth-of-type(2) td').rowSpan,2);
assert.equal(testPage.querySelectorAll('.sheetAnswer').length,2);
const han=w.zipText({'Contents/header.xml':'<h><charPr id="1" height="1200" textColor="#225577"><bold/></charPr><paraPr id="2"><align horizontal="CENTER"/></paraPr><borderFill id="3"><winBrush faceColor="#BBDDEE"/></borderFill></h>','Contents/section0.xml':'<s><p><run><tbl><tr><tc borderFillIDRef="3"><cellSpan colSpan="2" rowSpan="1"/><subList><p paraPrIDRef="2"><run charPrIDRef="1"><t>활동지</t></run></p></subList></tc></tr><tr><tc><p/></tc><tc><p/></tc></tr></tbl></run></p></s>'});
const ho={};await w.readTemplateFile(new File([han],'demo.hwpx'),ho);
w.renderSheet(testPage,ho.blocks,{});
assert.equal(testPage.querySelector('td').colSpan,2);
assert.equal(testPage.querySelector('td').style.backgroundColor,'rgb(187, 221, 238)');
assert.equal(testPage.querySelector('span').style.fontWeight,'bold');
assert.equal(testPage.querySelector('span').style.fontSize,'16px');
assert.equal(testPage.querySelector('.sheetLine').style.textAlign,'center');
console.log('PASS DOCX HWPX TXT, grid spans, styles');
await click('과제·제출');
const upload=find('.templateUpload input');
Object.defineProperty(upload,'files',{value:[new File([Buffer.from(fixtures.docx,'base64')],'test.docx')]});
await upload.onchange();
assert.equal(find('.templateUpload textarea').value,expected);
assert.equal(find('.templateUpload .formPage td').textContent.startsWith('근거'),true);
find('.templateUpload .formPage td button').click();
assert.equal(find('.templateUpload .formPage').querySelectorAll('[title="답변 칸 해제"]').length,2);
find('.templateUpload .formPage td button').click();
assert.equal(find('.templateUpload textarea').value,expected);
await click('과제 배포');
await change('student');await click('과제·제출');await click('양식으로 시작');
let field=find('article .formPage table textarea');assert(field);assert.equal(find('#body').value,expected);
assert.equal(find('#body').readOnly,true);assert.equal(field,w.document.activeElement);
assert.equal(find('article .formPage td').textContent,'근거');
field.dispatchEvent(new w.Event('compositionstart'));field.value='나';field.dispatchEvent(new w.InputEvent('input',{isComposing:true}));field.dispatchEvent(new w.Event('compositionend'));
field.value='';field.dispatchEvent(new w.Event('input'));
assert.equal(find('#body').value,expected);
field.value='나의 주장';field.dispatchEvent(new w.Event('input'));await w.tick();await pause();
const docx=new File([w.wordFile([])],'answer.docx');
assert.equal(await w.readTemplateFile(docx),expected.replace('[[답변]]','나의 주장'));
assert.equal(find('#ink .source-template').textContent,'첫 질문\n근거  |  ');assert.equal(find('#ink .source-normal').textContent,'나의 주장');assert.match(find('#templateProgress').textContent,/답변 1 \/ 1/);
await click('과제·제출');await click('초고 제출');await click('내 제출본·비교');
assert.equal(find('#submissionContent table .sheetAnswer').textContent,'나의 주장');
await change('teacher');await click('과제·제출');await click('입력 과정 보기');
assert.equal(find('#body').value,expected.replace('[[답변]]','나의 주장'));
assert.equal(find('article .formPage table .sheetAnswer').textContent,'나의 주장');
assert.equal(find('article .formPage textarea'),null);
await click('원본과 비교');assert(find('.templateDiff ins'));find('.templateDiff').close();
await click('입력 과정 재생');assert.equal(find('#body').value,expected);
await click('최신 원고');assert.match(find('#body').value,/나의 주장/);
await change('student');await click('과제·제출');await click('양식으로 시작');
const fields=[...w.document.querySelectorAll('article .formPage textarea')];assert.equal(fields.length,3);
fields[1].value='둘';fields[1].dispatchEvent(new w.Event('input'));
fields[0].value='첫째';fields[0].dispatchEvent(new w.Event('input'));
assert.equal(fields[1].value,'둘');assert.equal(fields[2].value,'');
fields[0].focus();fields[0].setSelectionRange(0,1);
w.history.back();await pause();assert(find('#exitClassroom').open);
find('#stayHere').click();assert(!find('#exitClassroom').open);
assert.equal(fields[0].value,'첫째');assert.equal(fields[1].value,'둘');assert.equal(fields[0].selectionEnd,1);
await w.tick();
console.log('PASS demo upload, distribution, answer selection, editing, teacher diff and replay');w.close();process.exit(0)
})().catch(e=>{console.error(e.stack.slice(0,580));process.exit(1)});
