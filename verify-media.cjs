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
assert(!find('#inlinePaper').hidden);
assert.equal(w.getComputedStyle(body).display,'none');
const regions=()=>Array.from(w.document.querySelectorAll('#inlinePaper .writingRegion > :last-child'));
assert.deepEqual(regions().map(r=>r.value),[original.slice(0,2),original.slice(2)]);
const inputValue=(field,v,type='insertText')=>{
 field.focus();field.dispatchEvent(new w.Event('beforeinput'));field.value=v;
 field.dispatchEvent(new w.InputEvent('input',{inputType:type,bubbles:true}));
};
const head=find('#inlinePaper th textarea');
assert.equal(head.value,'제목 <1>');
inputValue(head,'제목 수정');inputValue(head,'제목 2');
assert.equal(head,find('#inlinePaper th textarea'));
assert.equal(w.document.activeElement,head);
const gridPaste=new w.Event('paste',{bubbles:true,cancelable:true});gridPaste.clipboardData={getData:()=>'제목 2\t비교\n관찰\t기록'};
head.dispatchEvent(gridPaste);
assert.equal(find('#inlinePaper td:nth-child(2) textarea').value,'기록');
inputValue(find('#inlinePaper figure>input'),'자료');
const left=regions()[0],right=regions()[1];
inputValue(left,'앞 문장','insertFromPaste');
assert(find('#inlinePaper .source-red'));
right.focus();right.dispatchEvent(new w.Event('compositionstart'));
inputValue(right,'뒤 문장','insertCompositionText');
right.dispatchEvent(new w.Event('compositionend'));
assert.equal(right,regions()[1]);
assert.equal(body.value,'앞 문장【표 3】뒤 문장');
right.setSelectionRange(1,1);right.onkeyup();
assert.equal(body.selectionStart,body.value.indexOf('뒤')+1);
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
await input.onchange();find('#imageWidth').value='70';find('#saveFigure').click();
assert.deepEqual(regions().map(r=>r.value),['앞 문장','뒤',' 문장']);
const width=find('#inlinePaper select[aria-label="이미지 너비"]');width.value='40';width.onchange();
assert.equal(find('#inlinePaper img').closest('figure').style.width,'40%');
assert.equal(find('#inlinePaper th textarea').value,'제목 2');
function gesture(el,dx,cancel=false){
 el.setPointerCapture=()=>{};el.hasPointerCapture=()=>false;
 el.closest('.mediaFrame').getBoundingClientRect=()=>({width:500});
 const event={button:0,currentTarget:el,pointerId:1,clientX:200,clientY:200,preventDefault(){}};
 el.onpointerdown(event);
 el.onpointermove({...event,clientX:200+dx});
 if(cancel)el.onpointercancel({...event,type:'pointercancel'});
 else el.onpointerup({...event,clientX:200+dx,type:'pointerup'});
}
const handle=find('#inlinePaper img').parentElement.querySelector('.mediaResize');
gesture(handle,100,true);assert.equal(find('#inlinePaper img').closest('figure').style.width,'40%');
gesture(handle,100);assert.equal(find('#inlinePaper img').closest('figure').style.width,'60%');
gesture(find('#inlinePaper .cellScroll').parentElement.querySelector('.mediaResize'),-150);
assert.equal(find('#inlinePaper .cellScroll').closest('figure').style.width,'70%');
const originalText=body.value;
w.moveFigure(w.eval('blocks[1]'),0);
assert.deepEqual(regions().map(r=>r.value),['','앞 문장','뒤 문장']);
assert(find('#inlinePaper .source-red'));
w.moveFigure(w.eval('blocks[0]'),body.value.lastIndexOf('뒤')+1);
assert.equal(body.value,originalText);
assert.equal(find('#inlinePaper img').closest('figure').style.width,'60%');
assert.equal(find('#inlinePaper .cellScroll').closest('figure').style.width,'70%');
const imageFig=find('#inlinePaper img').closest('figure');
const arrange=imageFig.querySelector('select[aria-label="자료 배치"]');
assert.equal(arrange.value,'left');
arrange.value='right';arrange.onchange();
assert.equal(imageFig.style.left,'40%');
assert.equal(imageFig.querySelector('.mediaResize').style.left,'0px');
assert.equal(regions()[2].parentElement.style.getPropertyValue('--side'),'right');
assert.equal(regions()[2].getAttribute('contenteditable'),'plaintext-only');
const jpeg=Buffer.from(find('#inlinePaper img').src.split(',')[1],'base64');
assert.equal(jpeg.readUInt16BE(0),0xffd8);assert.equal((await loadImage(jpeg)).width,1440);
const title=find('#manuscriptTitle');title.value='자료 원고';title.dispatchEvent(new w.Event('input'));
const blob=w.wordFile([body.value]),doc=await blob.text();
assert(Buffer.from(await blob.arrayBuffer()).includes(jpeg));
assert(doc.includes('<wp:wrapSquare wrapText="left"/>')&&doc.includes('<wp:positionH relativeFrom="column"><wp:posOffset>2390775</wp:posOffset>'));
const example=w.visibleLayout(w.eval("get('layout')"),body.value);
const photo=example[2].media['【그림 4】'],grid=example[2].media['【표 4】'];
const sampleText='창가의 빈자리를 보았다. 의자 하나만 책상에서 반 뼘쯤 물러나 있었다. 누군가 일어났다고 쓰려다가 지웠다. 그림자가 길게 늘어졌다. 다시 보니 가장 눈에 띈 것은 햇빛이었다. ';
const testLayout=['left',18,{media:{
 '【그림 1】':{...photo,width:35,place:0,wrap:true,dropY:36,caption:'창가의 풍경'},
 '【그림 2】':{...photo,width:30,place:65,wrap:false,dropY:0,caption:''},
 '【표 1】':{...grid,width:43,place:90,wrap:true,dropY:25,caption:'두 문장의 비교'},
 '【표 2】':{...grid,width:60,place:50,wrap:false,dropY:0,caption:''}
}}];
const oldLayout=w.eval("get('layout')");
w.put('layout',testLayout);
const placed=w.wordFile(['문장실 배치 확인','','【그림 1】'+sampleText.repeat(2),'','【표 1】'+sampleText.repeat(2),'','【그림 2】그림 아래의 문장','','【표 2】표 아래의 문장']);
const adjacent=await w.wordFile(['【그림 1】【표 1】【그림 2】【표 2】다음 문장']).text();
assert(adjacent.match(/w:after="[1-9]\d+"/g)?.length>=2);
assert(!adjacent.includes('【그림 1】'));
if(process.env.MEDIA_TEST_HWP){
 const {pathToFileURL}=require('node:url'),path=require('node:path');
 const entry=require.resolve('@rhwp/core'),lib=await import(pathToFileURL(entry));
 await lib.default({module_or_path:fs.readFileSync(path.join(path.dirname(entry),'rhwp_bg.wasm'))});
 globalThis.measureTextWidth=(font,t)=>{ctx.font=font;return ctx.measureText(t).width};
 const lines=['문장실 배치 확인','','【그림 1】'+sampleText.repeat(2),'','【표 1】'+sampleText.repeat(2),'','【그림 2】그림 아래의 문장','','【표 2】표 아래의 문장'];
 const plan=w.hwpPlan(lines),hwp=await w.hwpExport(lib.HwpDocument,plan);
 const bytes=new Uint8Array(await hwp.arrayBuffer());
 fs.writeFileSync(process.env.MEDIA_TEST_HWP,bytes);
 const file=new lib.HwpDocument(bytes);
 const controls=JSON.parse(file.getControls()).filter(c=>['gso','tbl'].includes(c.ctrlId));
 assert.deepEqual(controls.map(c=>[c.ctrlId,c.para,c.props.Width,c.props.HorzOffset,c.props.VertOffset,c.props.TextWrap]),[
  ['gso',2,16470,0,2700,0],['tbl',4,20234,22940,1875,0],['gso',6,14117,21410,0,1],['tbl',8,28234,9411,0,1]
 ]);
 assert.equal(file.getTextInCell(0,4,0,4,0,0,40),'기록');
 assert.equal(file.getTextRange(0,2,0,500),sampleText.repeat(2));
 assert(file.getTextInCell(0,2,0,0,0,0,60).includes('창가의 풍경'));
 const archive=Object.create(null);await w.templateParts(file.exportHwpx(),false,archive);
 const section=new TextDecoder().decode(archive['Contents/section0.xml']);
 assert(section.includes('textFlow="LEFT_ONLY"')&&section.includes('textFlow="RIGHT_ONLY"'));
 assert(section.includes('right="108000"')&&section.includes('bottom="54000"'));
 assert(Buffer.from(archive['BinData/image1.jpg']).equals(jpeg));
 file.free();
 const plain=await w.hwpExport(lib.HwpDocument,w.hwpPlan(['문장','두 번째 문장','','끝']));
 const check=new lib.HwpDocument(new Uint8Array(await plain.arrayBuffer()));
 assert.equal(check.getTextRange(0,3,0,10),'끝');check.free();
 console.log('PASS binary HWP, pictures, editable table, offsets, anchors, captions and wrap direction');
}
w.put('layout',oldLayout);
const xml=await placed.text();
assert(xml.includes('<wp:wrapTopAndBottom/>')&&xml.includes('wrapText="right"'));
assert(xml.includes('<wp:posOffset>342900</wp:posOffset>'));
assert(xml.includes('w:tblpX="4828" w:tblpY="375"')&&xml.includes('<w:tblLayout w:type="fixed"/>'));
assert(xml.includes('w:pgSz w:w="11906" w:h="16838"'));
if(process.env.MEDIA_TEST_DOC)fs.writeFileSync(process.env.MEDIA_TEST_DOC,Buffer.from(await placed.arrayBuffer()));
w.HTMLImageElement.prototype.decode=async function(){await loadImage(this.src)};
let printed=false;w.print=()=>{printed=true;assert(find('#printPaper img'));assert.equal(find('#printPaper table').style.width,'70%')};
find('#fileFormat').value='pdf';await find('#downloadPaper').onclick();assert(printed);
assert(doc.includes('<w:tblW w:w="6588"')&&doc.includes('<w:tbl>')&&doc.includes('word/media/image1.jpg')&&doc.includes('<w:drawing>'));
await pause();await w.tick();await w.tick();const data=w.sessionStorage.getItem(key),saved=body.value;w.close();
w=render('teacher',data);await pause();
find('#tiled0').click();await pause();
assert(find('#inlinePaper img'));assert.equal(find('#inlinePaper th').textContent,'제목 2');
assert.equal(find('#inlinePaper figure button'),null);assert(regions().every(r=>r.readOnly));
find('#line').value=0;find('#line').oninput({target:find('#line')});assert(find('#inlinePaper').hidden);
find('#live').click();assert(find('#inlinePaper img'));await pause();w.close();
w=render('student',data);await pause();
assert.equal(find('#body').value,saved);
assert(!find('#inlinePaper').hidden);assert.equal(find('#inlinePaper th textarea').value,'제목 2');assert.equal(find('#inlinePaper img').closest('figure').style.width,'60%');assert.equal(find('#inlinePaper .cellScroll').closest('figure').style.width,'70%');assert(find('#inlinePaper img'));assert(find('#inlinePaper th'));
const toggle=[...w.document.querySelectorAll('#tools button')].find(btn=>btn.textContent==='글 전체 편집');
toggle.click();assert(find('#inlinePaper').hidden);toggle.click();assert(!find('#inlinePaper').hidden);
const snap=w.visibleLayout(JSON.parse(data).docs.find(d=>d.kind==='layout'&&d.data[2]?.media).data,saved);
assert.deepEqual(Object.keys(snap[2].media),['【표 4】','【그림 4】']);
assert.equal(find('#inlinePaper img').closest('figure').style.left,'40%');
assert.equal(regions()[2].parentElement.style.getPropertyValue('--side'),'right');
find('#inlinePaper figure button:last-child').click();assert(!find('#inlinePaper table'));assert(find('#inlinePaper img'));
find('#inlinePaper figure button:last-child').click();assert(find('#inlinePaper').hidden);assert.equal(find('#body').value,'앞 문장뒤 문장');
console.log('PASS media insert, edit, export, persistence, snapshot filtering and delete');w.close();process.exit(0);
})().catch(e=>{console.error(e.stack.slice(0,650));process.exit(1)});
