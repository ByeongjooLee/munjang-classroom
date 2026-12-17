// Optional client integration test. Requires jsdom 26 and @napi-rs/canvas on NODE_PATH.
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
let w=render('student');await pause();
const find=s=>w.document.querySelector(s);
let body=find('#body'),original=body.value;
body.setSelectionRange(2,2);
find('#insertTable').click();assert(find('#figureDialog').open);
find('#tableRows').value=2;find('#tableRows').onchange();
assert.equal(w.document.querySelectorAll('#tableGrid input').length,6);
const paste=new w.Event('paste',{bubbles:true,cancelable:true});paste.clipboardData={getData:()=>'가\t나\n1\t2'};
find('#tableGrid input').dispatchEvent(paste);assert.equal(find('#tableGrid input:nth-child(5)').value,'2');
const field=find('#tableGrid input');field.value='제목 <1>';field.oninput();
find('#saveFigure').click();
assert.equal(body.value,original.slice(0,2)+'【표 1】'+original.slice(2));
assert.equal(find('#figurePreview th').textContent,'제목 <1>');
find('#figurePreview figure button').click();find('#figureCaption').value='자료';find('#saveFigure').click();
assert.match(find('#figurePreview figcaption').textContent,/자료/);
find('#insertImage').click();
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const sample=createCanvas(1800,900),ctx=sample.getContext('2d');
ctx.fillStyle='#30796f';ctx.fillRect(50,50,1000,800);
const bytes=sample.toBuffer('image/png');
w.createImageBitmap=async file=>Object.assign(await loadImage(file.bytes),{close(){}});
w.HTMLCanvasElement.prototype.getContext=function(){
 const element=this;
 return {fillRect(...args){element.canvas=createCanvas(element.width,element.height);const ctx=element.canvas.getContext('2d');ctx.fillStyle=this.fillStyle;ctx.fillRect(...args)},
 drawImage(...args){element.canvas.getContext('2d').drawImage(...args)}};
};
w.HTMLCanvasElement.prototype.toDataURL=function(...args){return this.canvas.toDataURL(...args)};
const input=find('#imageFile');Object.defineProperty(input,'files',{value:[{type:'image/png',size:bytes.length,bytes}]});
await input.onchange();find('#saveFigure').click();
const jpeg=Buffer.from(find('#figurePreview img').src.split(',')[1],'base64');
assert.equal(jpeg.readUInt16BE(0),0xffd8);assert.equal((await loadImage(jpeg)).width,1440);
const title=find('#manuscriptTitle');title.value='자료 원고';title.dispatchEvent(new w.Event('input'));
const blob=w.wordFile([body.value]),doc=await blob.text();
assert(Buffer.from(await blob.arrayBuffer()).includes(jpeg));
if(process.env.MEDIA_TEST_DOC)fs.writeFileSync(process.env.MEDIA_TEST_DOC,Buffer.from(await blob.arrayBuffer()));
w.HTMLImageElement.prototype.decode=async function(){await loadImage(this.src)};
let printed=false;w.print=()=>{printed=true;assert(find('#printPaper img'));assert(find('#printPaper table'))};
find('#fileFormat').value='pdf';await find('#downloadPaper').onclick();assert(printed);
assert(doc.includes('<w:tbl>')&&doc.includes('word/media/image1.jpg')&&doc.includes('<w:drawing>'));
await pause();await w.tick();await w.tick();const data=w.sessionStorage.getItem(key),saved=body.value;w.close();
w=render('student',data);await pause();
assert.equal(find('#body').value,saved);
find('#figurePreview').open=true;await pause();assert(find('#figurePreview img'));assert(find('#figurePreview th'));
const snap=w.visibleLayout(JSON.parse(data).docs.find(d=>d.kind==='layout'&&d.data[2]?.media).data,saved);
assert.deepEqual(Object.keys(snap[2].media),['【표 2】','【그림 1】']);
find('#figurePreview figure button:last-child').click();assert(!find('#figurePreview table'));assert(find('#figurePreview img'));
console.log('PASS media insert, edit, export, persistence, snapshot filtering and delete');w.close();process.exit(0);
})().catch(e=>{console.error(e.stack.slice(0,650));process.exit(1)});
