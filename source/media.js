// Keep the native editor and its UTF-16 offsets intact. Only anchors enter the typing log.
const figurePattern=/【(?:그림|표) \d+】/g;
function figureData(key,layout){
 const m=layout?.[2]?.media?.[key];
 if(!m||typeof m.caption!=='string')return;
 if(key.startsWith('【그림'))return typeof m.src==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(m.src)&&m.width===mediaWidth(m)&&Number.isFinite(m.ratio)&&m.ratio>0&&m.ratio<=100?m:null;
 return Array.isArray(m.rows)&&m.rows.length&&m.rows.length<=20&&m.rows.every(r=>Array.isArray(r)&&r.length&&r.length<=8&&r.every(c=>typeof c==='string'))?m:null;
}
function showMediaCopy(parent,snapshot){
 if(!snapshot.layout?.[2]?.media||!snapshot.text.match(figurePattern))return;
 const panel=courseEl('details',undefined,parent);panel.open=true;
 courseEl('summary','그림과 표가 포함된 원고',panel);
 renderFigures(courseEl('div',undefined,panel),snapshot.text,snapshot.layout);
}
function renderFigures(root,text,layout){
 root.classList.add('figurePage');root.replaceChildren();
 let offset=0;
 for(const hit of text.matchAll(figurePattern)){
  const key=hit[0],m=figureData(key,layout);if(!m)continue;
  root.append(text.slice(offset,hit.index));offset=hit.index+key.length;
  const fig=courseEl('figure',undefined,root);fig.dataset.offset=hit.index;
  if(m.src){
   const image=courseEl('img',undefined,fig);image.src=m.src;image.alt=m.caption||key;image.style.width=m.width+'%';
  }else{
   const table=courseEl('table',undefined,fig);table.style.width=mediaWidth(m)+'%';
   m.rows.forEach((row,i)=>{const tr=table.insertRow();row.forEach(c=>courseEl(i?'td':'th',c,tr))});
  }
  courseEl('figcaption',key+' '+m.caption,fig);

 }
 root.append(text.slice(offset));
}
function canInsertFigure(){return !teacher&&!locked&&seat.value&&!composing&&pos===null&&!history[0]?.sheet}
// Native text regions share the original textarea's offsets, IME and provenance log.
const paperInput=body.closest('.paperInput'),inlinePaper=courseEl('div',undefined,paperInput);
inlinePaper.id='inlinePaper';inlinePaper.hidden=true;
const textMode=courseEl('button','글 전체 편집',$('tools'));
textMode.type='button';textMode.hidden=true;textMode.title='그림과 표를 위치 표시로 바꾸고 여러 문단을 한 번에 선택합니다.';
let inlineId='',plainMode=false,regions=[],blocks=[],syncingSelection=false;
textMode.onclick=()=>{plainMode=!plainMode;updateFigures();body.focus()};
const nativeRange=body.setSelectionRange.bind(body),nativeFocus=body.focus.bind(body),nativeSelect=body.select.bind(body);
body.select=()=>{
 if(!inlinePaper.hidden){plainMode=true;updateFigures();nativeFocus()}
 nativeSelect();
};
function selectRegion(focus,options){
 if(inlinePaper.hidden||syncingSelection)return;
 const a=body.selectionStart,b=body.selectionEnd;
 const part=regions.find(r=>a>=r.start&&b<=r.start+r.field.value.length);
 if(!part)return;
 syncingSelection=true;
 try{
  if(focus)part.field.focus(options);
  part.field.setSelectionRange(a-part.start,b-part.start,body.selectionDirection);
 }finally{syncingSelection=false}
}
body.focus=options=>inlinePaper.hidden?nativeFocus(options):selectRegion(true,options);
body.setSelectionRange=(...args)=>{
 nativeRange(...args);
 selectRegion(inlinePaper.contains(document.activeElement));
};
function makeRegion(){
 const wrap=courseEl('div',undefined,inlinePaper);wrap.className='writingRegion';
 const ink=courseEl('div',undefined,wrap);ink.setAttribute('aria-hidden','true');
 const field=courseEl('textarea',undefined,wrap);field.rows=1;field.setAttribute('aria-label','원고 본문 '+(regions.length+1));
 const r={field,ink,start:0};
 function mirror(){
  if(syncingSelection||document.activeElement!==field||inlinePaper.hidden)return;
  nativeRange(r.start+field.selectionStart,r.start+field.selectionEnd,field.selectionDirection);
 }
 field.onfocus=()=>{symbolTarget=body;mirror()};
 field.onselect=field.onkeyup=field.onmouseup=field.onblur=mirror;
 field.addEventListener('selectionchange',mirror);
 field.onbeforeinput=()=>{mirror();body.onbeforeinput()};
 field.oncompositionstart=()=>{composing=true;wrap.classList.add('inComposition')};
 field.oncompositionend=()=>{wrap.classList.remove('inComposition');body.oncompositionend()};
 field.oninput=e=>{
  if(field.readOnly||inlineId!==seat.value||!wrap.isConnected)return;
  body.setRangeText(field.value,r.start,r.end,'end');mirror();body.oninput(e);
 };
 field.onkeydown=e=>{
  if(e.isComposing||e.shiftKey||e.ctrlKey||e.metaKey||field.selectionStart!==field.selectionEnd)return;
  const dir=e.key==='ArrowLeft'&&!field.selectionStart?-1:e.key==='ArrowRight'&&field.selectionEnd===field.value.length?1:0;
  const next=regions[regions.indexOf(r)+dir];
  if(dir&&next){e.preventDefault();next.field.focus();const at=dir<0?next.field.value.length:0;next.field.setSelectionRange(at,at);nativeRange(next.start+at,next.start+at)}
 };
 regions.push(r);return r;
}
function syncRegion(r,start,end,cited){
 const value=draft.slice(start,end);r.start=start;r.end=end;
 if(r.field.value!==value)r.field.value=value;
 r.field.readOnly=teacher||locked||pos!==null;
 r.ink.replaceChildren();
 for(let i=start;i<end;){
  const color=provenanceColor(provenance[i],cited);let j=i+1;
  while(j<end&&provenanceColor(provenance[j],cited)===color)j++;
  courseEl('span',draft.slice(i,j),r.ink).className='source-'+color;i=j;
 }
 r.ink.append('\u200b');
}
function mediaWidth(m){return Number.isInteger(m?.width)&&m.width>=20&&m.width<=100?m.width:100}
function selectWidth(select,n){
 select.replaceChildren();
 for(const v of [...new Set([20,40,55,70,85,100,n])].sort((a,b)=>a-b))select.add(new Option(v+'%',v));
 select.value=n;
}
// The painted text shares line breaks with the textarea. Use its visible glyphs to locate the drop caret.
function figureTarget(x,y){
 const bounds=inlinePaper.getBoundingClientRect();
 if(x<bounds.left-16||x>bounds.right+16||y<bounds.top-12||y>bounds.bottom+12)return;
 let best,dist=Infinity;
 for(const r of regions){
  const box=r.ink.getBoundingClientRect(),d=Math.max(box.top-y,y-box.bottom,0);
  if(d<dist){best=r;dist=d}
 }
 if(!best)return;
 const {ink,start,end,field}=best,box=ink.getBoundingClientRect();
 if(y<box.top||y>box.bottom||!field.value.length){
  const first=y<box.top||!field.value.length;
  return {at:first?start:end,left:box.left,top:first?box.top:box.bottom-3,wide:box.width};
 }
 const px=Math.max(box.left+1,Math.min(box.right-1,x));
 const caret=document.caretPositionFromPoint?.(px,y);
 const point=caret?{startContainer:caret.offsetNode,startOffset:caret.offset}:document.caretRangeFromPoint?.(px,y);
 if(!point||!ink.contains(point.startContainer))return;
 const range=document.createRange();range.selectNodeContents(ink);range.setEnd(point.startContainer,point.startOffset);
 let offset=Math.min(field.value.length,range.toString().length);
 if(offset&&/[\uDC00-\uDFFF]/.test(field.value[offset]))offset--;
 range.collapse(false);
 const rect=range.getBoundingClientRect();
 return {at:start+offset,left:rect.height?rect.left:px,top:rect.height?rect.top:y-10,height:rect.height||20};
}
function moveFigure(b,to){
 const {key,at}=b;
 if(!canInsertFigure()||!b.fig.isConnected||draft.slice(at,at+key.length)!==key||!Number.isInteger(to)||to<0||to>draft.length||(to>=at&&to<=at+key.length))return;
 const dest=to>at?to-key.length:to;
 // Separate splice records preserve text provenance and existing feedback anchors between the two positions.
 before=[at,at+key.length];body.setRangeText('',...before,'end');record('자료 이동 시작');
 before=[dest,dest];body.setRangeText(key,dest,dest,'end');record('자료 이동 완료');
 body.focus({preventScroll:true});
 blocks.find(other=>other.at===dest)?.fig.scrollIntoView({block:'nearest'});
}
function figureHandles(b,controls,save){
 const {fig}=b,image=fig.querySelector('img'),content=image||fig.querySelector('.cellScroll');
 const frame=document.createElement('div');frame.className='mediaFrame';content.before(frame);frame.append(content);
 const move=courseEl('button','⠿ 끌어 이동',controls);move.className='mediaMove';controls.children[1].before(move);
 move.title='문장 사이로 끌어 놓기 · 방향키로 앞뒤 이동';
 const select=courseEl('select',undefined,controls);select.setAttribute('aria-label',image?'이미지 너비':'표 너비');move.after(select);
 const resize=courseEl('button','↔',frame);resize.className='mediaResize';resize.title='좌우로 끌어 너비 조절';
 resize.setAttribute('aria-label',(image?'이미지':'표')+' 너비 조절');
 function show(n){
  content.style.width=n+'%';resize.style.left='min(calc('+(50+n/2)+'% + 10px), 100%)';
  resize.setAttribute('aria-label',(image?'이미지':'표')+' 너비 '+n+'%, 좌우 방향키로 조절');
  if(!image)fig.querySelectorAll('textarea').forEach(fitCell);
 }
 function commit(n){
  if(n!==mediaWidth(b.item)){delete resize.dataset.editKey;save(resize,{width:n})}
  show(mediaWidth(b.item));selectWidth(select,mediaWidth(b.item));
 }
 show(mediaWidth(b.item));selectWidth(select,mediaWidth(b.item));
 select.onchange=()=>commit(+select.value);
 resize.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();commit(Math.min(100,Math.max(20,mediaWidth(b.item)+(e.key==='ArrowLeft'?-5:5))));
 };
 move.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();const i=blocks.indexOf(b);
  moveFigure(b,e.key==='ArrowUp'?regions[i].start:regions[i+1].end);
 };
 function begin(e){
  if(e.button!==0||e.isPrimary===false||!canInsertFigure()||inlinePaper.classList.contains('mediaDragging'))return;
  const handle=e.currentTarget,sizing=handle===resize,id=e.pointerId,initial=mediaWidth(b.item),width=frame.getBoundingClientRect().width;
  const original=draft,paper=seat.value;
  e.preventDefault();handle.setPointerCapture(id);
  let x=e.clientX,y=e.clientY,n=initial,dragged=false,raf=0,done=false,target;
  const hint=courseEl('div',undefined,document.body),line=courseEl('div',undefined,document.body);
  hint.className='mediaHint';line.className='mediaDrop';line.hidden=hint.hidden=true;
  inlinePaper.classList.add('mediaDragging');
  if(!sizing)inlinePaper.classList.add('mediaMoving');
  function update(){
   if(!dragged)return;
   hint.hidden=false;hint.style.left=Math.min(innerWidth-136,x+14)+'px';hint.style.top=Math.max(4,y-44)+'px';
   if(sizing){
    const next=Math.max(20,Math.min(100,Math.round(initial+200*(x-e.clientX)/width)));
    if(n!==next){n=next;show(n)}
    hint.textContent=n+'%';return;
   }
   fig.classList.add('movingSource');target=figureTarget(x,y);
   line.hidden=!target;hint.textContent=(image?'그림':'표')+(target?' 옮기기':' · 본문에 놓기');
   if(target)Object.assign(line.style,{left:target.left+'px',top:target.top+'px',width:(target.wide||3)+'px',height:(target.height||3)+'px'});
  }
  function scroll(){
   if(done||!dragged||sizing)return;
   const dy=y<110?-13:y>innerHeight-56?13:0;
   if(dy){
    const scroller=inlinePaper.closest('article');
    if(scroller&&scroller.scrollHeight>scroller.clientHeight&&/auto|scroll/.test(getComputedStyle(scroller).overflowY))scroller.scrollBy(0,dy);
    else window.scrollBy(0,dy);
    update();
   }
   raf=requestAnimationFrame(scroll);
  }
  function track(ev){
   if(ev.pointerId!==id)return;
   x=ev.clientX;y=ev.clientY;
   if(!dragged&&Math.hypot(x-e.clientX,y-e.clientY)>4){dragged=true;scroll()}
   update();
  }
  function finish(ev){
   if(done||ev.pointerId!=null&&ev.pointerId!==id)return;
   const accept=ev.type==='pointerup'&&original===draft&&paper===seat.value&&fig.isConnected&&canInsertFigure();
   if(accept)track(ev);
   done=true;cancelAnimationFrame(raf);hint.remove();line.remove();
   inlinePaper.classList.remove('mediaDragging','mediaMoving');fig.classList.remove('movingSource');
   handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null;
   window.removeEventListener('keydown',escape,true);window.removeEventListener('blur',finish);
   if(handle.hasPointerCapture(id))handle.releasePointerCapture(id);
   if(sizing){if(accept)commit(n);else show(initial)}
   else if(accept&&dragged&&target)moveFigure(b,target.at);
   else if(accept&&!dragged&&handle===image)openFigure('그림',b.at,b.key);
  }
  function escape(ev){if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();finish(ev)}}
  handle.onpointermove=track;handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=finish;
  window.addEventListener('keydown',escape,true);window.addEventListener('blur',finish);
 }
 move.onpointerdown=resize.onpointerdown=begin;
 if(image){image.draggable=false;image.onpointerdown=begin}
}
function makeBlock(hit,item,editable){
 const fig=courseEl('figure',undefined,inlinePaper);
 const b={fig,key:hit[0],at:hit.index,item,editable};blocks.push(b);
 const kind=item.src?'그림':'표';
 const number=blocks.filter(other=>!!other.item.src===!!item.src).length;
 const controls=courseEl('div',undefined,fig);controls.className='figureControls';
 courseEl('strong',kind+' '+number,controls);
 const error=courseEl('div',undefined,fig);error.setAttribute('role','alert');
 function save(field,patch){
  if(!editable||teacher||locked||pos!==null||inlineId!==seat.value||!fig.isConnected)return;
  const next={...b.item,...patch};
  const result=storeFigure(kind,b.at,b.key,next,field.dataset.editKey===b.key,error);
  if(!result)return false;
  const old=b.key;b.item=next;b.key=result.token;field.dataset.editKey=b.key;
  if(old!==b.key){
   before=[b.at,b.at+old.length];body.setRangeText(b.key,...before,'end');record(kind+' 수정');
  }
  return true;
 }
 function bind(field,change){
  field.onfocus=()=>{delete field.dataset.editKey;nativeRange(b.at+b.key.length,b.at+b.key.length)};
  field.oninput=change;
 }
 if(editable){
  courseEl('button',item.src?'이미지 교체':'행·열 편집',controls).onclick=()=>openFigure(kind,b.at,b.key);
  courseEl('button','삭제',controls).onclick=()=>{
   if(canInsertFigure()&&confirm((item.src?'그림을':'표를')+' 원고에서 삭제할까요?')){
    before=[b.at,b.at+b.key.length];body.setRangeText('',...before,'end');record('삽입물 삭제');body.focus();
   }
  };
 }
 if(item.src){
  const image=courseEl('img',undefined,fig);image.src=item.src;image.alt=item.caption||'그림';image.style.width=item.width+'%';

 }else{
  const scroll=courseEl('div',undefined,fig);scroll.className='cellScroll';scroll.style.width=mediaWidth(item)+'%';
  const table=courseEl('table',undefined,scroll);table.style.minWidth=item.rows[0].length*56+'px';
  item.rows.forEach((row,i)=>{
   const tr=table.insertRow();
   row.forEach((value,j)=>{
    const cell=courseEl(i?'td':'th',undefined,tr);
    if(!editable){cell.textContent=value;return}
    const field=courseEl('textarea',undefined,cell);field.rows=1;field.maxLength=500;field.value=value;
    field.setAttribute('aria-label',(i+1)+'행 '+(j+1)+'열');
    field.onpaste=event=>{
     const text=event.clipboardData?.getData('text/plain');
     if(!text?.includes('\t'))return;
     event.preventDefault();
     const values=text.replace(/\r/g,'').replace(/\n$/,'').split('\n').map(line=>line.split('\t'));
     const rows=b.item.rows.map(r=>r.slice());
     if(i+values.length>rows.length||values.some((r,k)=>j+r.length>rows[i+k].length||r.some(v=>v.length>500))){
      error.textContent='붙여넣을 범위가 큽니다. 행·열 편집에서 표를 늘리거나 각 칸을 500자 이내로 줄여 주세요.';return;
     }
     values.forEach((r,y)=>r.forEach((v,x)=>rows[i+y][j+x]=v));
     if(save(field,{rows}))values.forEach((r,y)=>r.forEach((v,x)=>{
      const target=table.rows[i+y].cells[j+x].firstElementChild;target.value=v;fitCell(target);
     }));
    };
    bind(field,()=>{
     const rows=b.item.rows.map(r=>r.slice());rows[i][j]=field.value;
     if(!save(field,{rows}))field.value=b.item.rows[i][j];
     fitCell(field);
    });
   });
  });
 }
 if(editable){
  figureHandles(b,controls,save);
  const cap=courseEl('input',undefined,fig);cap.maxLength=160;cap.value=item.caption;
  cap.placeholder=kind+' 설명이나 출처 입력';cap.setAttribute('aria-label',kind+' 설명');
  bind(cap,()=>{if(!save(cap,{caption:cap.value}))cap.value=b.item.caption;else if(item.src)fig.querySelector('img').alt=cap.value||'그림'});
 }else if(item.caption)courseEl('figcaption',item.caption,fig);
 return b;
}
function fitCell(field){field.style.height='auto';field.style.height=Math.max(38,field.scrollHeight+2)+'px'}
function fitTables(){inlinePaper.querySelectorAll('td textarea,th textarea').forEach(fitCell)}
let paperWidth;
new ResizeObserver(()=>{if(paperWidth!==inlinePaper.clientWidth){paperWidth=inlinePaper.clientWidth;fitTables()}}).observe(inlinePaper);
function updateFigures(){
 const layout=get('layout'),switched=inlineId!==seat.value;
 if(switched){inlineId=seat.value;plainMode=false}
 const hits=history[0]?.sheet||!layout?.[2]?.media?[]:Array.from(draft.matchAll(figurePattern)).filter(h=>figureData(h[0],layout));
 textMode.hidden=!hits.length||teacher;
 if(!hits.length)plainMode=false;
 textMode.textContent=plainMode?'그림·표 펼치기':'글 전체 편집';
 inlinePaper.hidden=!hits.length||plainMode;
 paperInput.classList.toggle('hasFigures',!inlinePaper.hidden);
 if(inlinePaper.hidden){regions=[];blocks=[];inlinePaper.replaceChildren();return}
 inlinePaper.style.fontSize=body.style.fontSize;inlinePaper.style.textAlign=body.style.textAlign;
 const editable=!teacher&&!locked&&pos===null;
 const rebuild=switched||blocks.length!==hits.length||hits.some((h,i)=>blocks[i].key!==h[0]||blocks[i].item!==layout[2].media[h[0]]||blocks[i].editable!==editable);
 if(rebuild){regions=[];blocks=[];inlinePaper.replaceChildren()}
 const cited=new Set([...draft.matchAll(/〔(\d+)〕/g)].map(m=>Number(m[1])));
 let start=0;
 hits.forEach((hit,i)=>{
  syncRegion(regions[i]||makeRegion(),start,hit.index,cited);
  const block=blocks[i]||makeBlock(hit,layout[2].media[hit[0]],editable);
  block.at=hit.index;start=hit.index+hit[0].length;
 });
 syncRegion(regions[hits.length]||makeRegion(),start,draft.length,cited);
 if(rebuild)fitTables();
}
$('tools').append(textMode);
const drawBeforeFigures=draw,formatBeforeFigures=applyFormat;
draw=function(){drawBeforeFigures();updateFigures()};
applyFormat=function(){formatBeforeFigures();updateFigures()};
const figureDialog=document.createElement('dialog');
figureDialog.id='figureDialog';figureDialog.setAttribute('aria-labelledby','figureTitle');
figureDialog.innerHTML='<h2 id="figureTitle"></h2><div id="imageFields"><label>그림 파일 <input type="file" id="imageFile" accept="image/jpeg,image/png,image/webp"></label><small>JPG · PNG · WebP, 최대 10MB. 저장할 때 크기를 줄입니다.</small><label>너비 <select id="imageWidth"><option value="40">40%</option><option value="70">70%</option><option value="100">100%</option></select></label><img id="imageSample" alt="선택한 그림"></div><div id="tableFields"><label>행 <select id="tableRows"></select></label> <label>열 <select id="tableCols"></select></label><p>첫 행은 제목입니다. 엑셀에서 복사한 셀도 붙여넣을 수 있습니다.</p><div id="tableGrid"></div></div><label>설명 <input id="figureCaption" maxlength="160" placeholder="제목이나 출처 (선택)"></label><p id="figureError" role="alert"></p><footer><button id="cancelFigure">취소</button><button id="saveFigure">넣기</button></footer>';
document.body.append(figureDialog);
for(const [kind,id] of [['그림','insertImage'],['표','insertTable']]){
 const b=courseEl('button',kind==='그림'?'이미지':'표',$('tools'));b.id=id;b.type='button';
 b.onclick=()=>openFigure(kind,body.selectionEnd);
}
for(const [id,n] of [['tableRows',20],['tableCols',8]])for(let i=1;i<=n;i++)$(id).add(new Option(i,i));
let figureEdit;
function refreshGrid(){
 const grid=$('tableGrid'),rows=+$('tableRows').value,cols=+$('tableCols').value;
 grid.replaceChildren();grid.style.gridTemplateColumns='repeat('+cols+',minmax(98px,1fr))';
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
  const cell=courseEl('input',undefined,grid);cell.maxLength=500;cell.value=figureEdit.cells[i][j];
  cell.setAttribute('aria-label',(i+1)+'행 '+(j+1)+'열');cell.oninput=()=>figureEdit.cells[i][j]=cell.value;
 }
}
$('tableRows').onchange=$('tableCols').onchange=refreshGrid;
$('tableGrid').addEventListener('paste',event=>{
 const text=event.clipboardData?.getData('text/plain');
 if(!text?.includes('\t')||event.target.tagName!=='INPUT')return;
 event.preventDefault();
 const rows=text.replace(/\r/g,'').replace(/\n$/,'').split('\n').map(row=>row.split('\t'));
 const cols=+$('tableCols').value,index=Array.from($('tableGrid').children).indexOf(event.target),r=Math.floor(index/cols),c=index%cols;
 if(r+rows.length>20||rows.some(row=>c+row.length>8||row.some(cell=>cell.length>500))){
  $('figureError').textContent='표는 20행 8열까지, 한 칸은 500자까지 붙여넣을 수 있습니다.';return;
 }
 rows.forEach((row,i)=>row.forEach((v,j)=>figureEdit.cells[r+i][c+j]=v));
 $('tableRows').value=Math.max(+$('tableRows').value,r+rows.length);
 $('tableCols').value=Math.max(cols,...rows.map(row=>c+row.length));
 $('figureError').textContent='';refreshGrid();
});
$('cancelFigure').onclick=()=>figureDialog.close();
function openFigure(kind,at,key){
 if(!canInsertFigure()||key&&draft.slice(at,at+key.length)!==key)return;
 const m=key&&figureData(key,get('layout'));
 for(const hit of draft.matchAll(figurePattern))if(at>hit.index&&at<hit.index+hit[0].length)at=hit.index+hit[0].length;
 figureEdit={kind,at,key,paper:seat.value,text:draft,image:m?.src?m:null,cells:Array.from({length:20},(_,i)=>Array.from({length:8},(_,j)=>m?.rows?.[i]?.[j]||''))};
 $('figureTitle').textContent=(kind==='그림'?'이미지':'표')+(key?' 수정':' 넣기');$('saveFigure').textContent=key?'수정 완료':'넣기';
 $('figureCaption').value=m?.caption||'';$('figureError').textContent='';$('saveFigure').disabled=false;
 $('imageFields').hidden=kind==='표';$('tableFields').hidden=kind==='그림';
 selectWidth($('imageWidth'),m?.width||70);$('imageFile').value='';$('imageSample').hidden=!m?.src;$('imageSample').removeAttribute('src');
 if(m?.src)$('imageSample').src=m.src;
 $('tableRows').value=m?.rows?.length||3;$('tableCols').value=m?.rows?.[0].length||3;
 if(kind==='표')refreshGrid();
 figureDialog.showModal();
}
async function compressedFigure(file){
 if(!file||!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>10*1024*1024)throw Error('10MB 이하의 JPG, PNG, WebP 파일을 선택하세요.');
 const img=await createImageBitmap(file).catch(()=>{throw Error('이미지를 읽지 못했습니다.')});
 try{
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  for(const limit of [1440,1100,850,600,420]){
   const scale=Math.min(1,limit/Math.max(img.width,img.height));
   canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const src=canvas.toDataURL('image/jpeg',.82);
   if(src.length<=220000&&canvas.height<=canvas.width*100)return {src,ratio:canvas.height/canvas.width};
  }
  throw Error('이미지가 너무 큽니다. 크기를 줄여 주세요.');
 }finally{img.close()}
}
$('imageFile').onchange=async()=>{
 const state=figureEdit,file=$('imageFile').files[0];state.image=null;$('imageSample').hidden=true;$('saveFigure').disabled=true;$('figureError').textContent='이미지 처리 중…';
 const current=()=>figureEdit===state&&$('imageFile').files[0]===file;
 try{const image=await compressedFigure(file);if(current()){state.image=image;$('imageSample').src=image.src;$('imageSample').hidden=false;$('figureError').textContent=''}}
 catch(e){if(current())$('figureError').textContent=e.message}
 finally{if(current())$('saveFigure').disabled=false}
};
$('saveFigure').onclick=()=>{
 const {kind,at,key,paper,text,image,cells}=figureEdit,err=$('figureError');
 if(!canInsertFigure()||seat.value!==paper||draft!==text||body.value!==text){err.textContent='원고가 바뀌었습니다. 다시 열어 주세요.';return}
 const caption=$('figureCaption').value.trim();
 if(kind==='그림'&&!image){err.textContent='이미지를 선택하세요.';return}
 const item=kind==='그림'?{...image,width:+$('imageWidth').value,caption}:{width:mediaWidth(get('layout')[2]?.media?.[key]),rows:cells.slice(0,+$('tableRows').value).map(r=>r.slice(0,+$('tableCols').value)),caption};
 const result=storeFigure(kind,at,key,item,false,err);
 if(!result)return;
 const {token}=result;
 plainMode=false;before=[at,at+(key?.length||0)];body.setRangeText(token,...before,'end');record(kind+(key?' 수정':' 삽입'));figureDialog.close();
 const block=blocks.find(b=>b.at===at);
 if(block){body.focus({preventScroll:true});block.fig.scrollIntoView({block:'center'})}
};
function storeFigure(kind,at,key,item,reuse,err){
 const layout=get('layout'),text=draft;
 err.textContent='';
 const media={...layout[2]?.media};
 if(!reuse&&key&&JSON.stringify(item)===JSON.stringify(media[key])){figureDialog.close();return}
 let n=1,token=key;
 if(!reuse){do{token='【'+kind+' '+n+++'】'}while(media[token]||draft.includes(token))}
 media[token]=item;
 const next=[layout[0]||'left',layout[1]||18,{...layout[2],media}];
 const size=()=>new TextEncoder().encode(JSON.stringify(next)).length;
 const end=at+(key?.length||0),after=text.slice(0,at)+token+text.slice(end);
 if(size()>600000)next[2].media=visibleLayout(next,after)[2].media;
 if(size()>600000){err.textContent='원고당 그림과 표 저장 한도(약 600KB)를 넘었습니다. 이미지 크기나 개수를 줄여 주세요.';return}
 if(!put('layout',next))return;
 return {token};
}


function figureWord(lines,esc,half,files,rels){
 const layout=get('layout');
 const para=v=>'<w:p><w:pPr><w:jc w:val="'+$('align').value+'"/></w:pPr><w:r><w:rPr><w:sz w:val="'+half+'"/></w:rPr><w:t xml:space="preserve">'+esc(v)+'</w:t></w:r></w:p>';
 function block(key,m){
  const label=para(key+' '+m.caption);
  if(m.rows){
   const borders=['top','bottom','left','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="6" w:color="839DA7"/>').join('');
   const grid=m.rows[0].map(()=>'<w:gridCol w:w="'+Math.floor(85*mediaWidth(m)/m.rows[0].length)+'"/>').join('');
   return '<w:tbl><w:tblPr><w:tblW w:w="'+(50*mediaWidth(m))+'" w:type="pct"/><w:jc w:val="center"/><w:tblBorders>'+borders+'</w:tblBorders></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid>'+m.rows.map(row=>'<w:tr>'+row.map(v=>'<w:tc>'+v.split('\n').map(para).join('')+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'+label;
  }
  const id=rels.length+1,name='media/image'+id+'.jpg',ns='http://schemas.openxmlformats.org/drawingml/2006/';
  const cx=Math.round(Math.min(52000*m.width,7400000/m.ratio)),extent=' cx="'+cx+'" cy="'+Math.round(cx*m.ratio)+'"';
  files['word/'+name]=Uint8Array.from(atob(m.src.split(',')[1]),c=>c.charCodeAt(0));
  rels.push('<Relationship Id="rId'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="'+name+'"/>');
  return '<w:p><w:r><w:drawing><wp:inline xmlns:wp="'+ns+'wordprocessingDrawing" xmlns:a="'+ns+'main" xmlns:pic="'+ns+'picture" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><wp:extent'+extent+'/><wp:docPr id="'+id+'" name="'+name+'"/><a:graphic><a:graphicData uri="'+ns+'picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+id+'" name="'+name+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext'+extent+'/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'+label;
 }
 return lines.map(line=>{
  let out='',at=0;
  for(const hit of line.matchAll(figurePattern)){
   const m=figureData(hit[0],layout);if(!m)continue;
   if(hit.index>at)out+=para(line.slice(at,hit.index));
   out+=block(hit[0],m);at=hit.index+hit[0].length;
  }
  return out+(at===line.length&&out?'':para(line.slice(at)));
 }).join('');
}
