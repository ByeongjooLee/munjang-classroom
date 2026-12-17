// Keep the native editor and its UTF-16 offsets intact. Only anchors enter the typing log.
const figurePattern=/【(?:그림|표) \d+】/g;
function figureData(key,layout){
 const m=layout?.[2]?.media?.[key];
 if(!m||typeof m.caption!=='string')return;
 if(key.startsWith('【그림'))return typeof m.src==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(m.src)&&[40,70,100].includes(m.width)&&Number.isFinite(m.ratio)&&m.ratio>0&&m.ratio<=100?m:null;
 return Array.isArray(m.rows)&&m.rows.length&&m.rows.length<=20&&m.rows.every(r=>Array.isArray(r)&&r.length&&r.length<=8&&r.every(c=>typeof c==='string'))?m:null;
}
function showMediaCopy(parent,snapshot){
 if(!snapshot.layout?.[2]?.media||!snapshot.text.match(figurePattern))return;
 const panel=courseEl('details',undefined,parent);panel.open=true;
 courseEl('summary','그림과 표가 포함된 원고',panel);
 renderFigures(courseEl('div',undefined,panel),snapshot.text,snapshot.layout);
}
function renderFigures(root,text,layout,editable=false){
 root.classList.add('figurePage');root.replaceChildren();
 let offset=0;
 for(const hit of text.matchAll(figurePattern)){
  const key=hit[0],m=figureData(key,layout);if(!m)continue;
  root.append(text.slice(offset,hit.index));offset=hit.index+key.length;
  const fig=courseEl('figure',undefined,root);fig.dataset.offset=hit.index;
  if(m.src){
   const image=courseEl('img',undefined,fig);image.src=m.src;image.alt=m.caption||key;image.style.width=m.width+'%';
  }else{
   const table=courseEl('table',undefined,fig);
   m.rows.forEach((row,i)=>{const tr=table.insertRow();row.forEach(c=>courseEl(i?'td':'th',c,tr))});
  }
  courseEl('figcaption',key+' '+m.caption,fig);
  if(editable){
   courseEl('button','수정',fig).onclick=()=>openFigure(m.src?'그림':'표',hit.index,key);
   courseEl('button','삭제',fig).onclick=()=>{
    if(canInsertFigure()&&draft===text&&confirm(key+'을 원고에서 삭제할까요?')){
     before=[hit.index,hit.index+key.length];body.setRangeText('',...before,'end');record('삽입물 삭제');body.focus();
    }
   };
  }
 }
 root.append(text.slice(offset));
}
function canInsertFigure(){return !teacher&&!locked&&seat.value&&!composing&&pos===null&&!history[0]?.sheet}
const previewShortcut=courseEl('button','그림·표 보기',$('tools'));
previewShortcut.type='button';previewShortcut.hidden=true;
previewShortcut.onclick=()=>{figurePanel.open=true;figurePanel.scrollIntoView({block:'start'})};
const figurePanel=document.createElement('details');
figurePanel.id='figurePreview';figurePanel.hidden=true;
figurePanel.innerHTML='<summary>그림과 표 미리보기</summary><div></div><button type="button">본문으로 돌아가기</button>';
body.closest('.paperInput').after(figurePanel);
figurePanel.lastElementChild.onclick=()=>{body.focus();body.scrollIntoView({block:'center'})};
let previewPaper,previewTimer;
function updateFigures(){
 clearTimeout(previewTimer);
 const layout=get('layout');
 figurePanel.hidden=!!history[0]?.sheet||!layout?.[2]?.media||!draft.match(figurePattern);
 previewShortcut.hidden=figurePanel.hidden;
 if(figurePanel.hidden){figurePanel.children[1].replaceChildren();return}
 if(previewPaper!==seat.value){previewPaper=seat.value;figurePanel.open=true}
 if(figurePanel.open)renderFigures(figurePanel.children[1],draft,layout,canInsertFigure());
}
figurePanel.ontoggle=updateFigures;
const drawBeforeFigures=draw;
draw=function(){
 drawBeforeFigures();
 if(figurePanel.open&&document.activeElement===body&&previewPaper===seat.value){
  clearTimeout(previewTimer);previewTimer=setTimeout(updateFigures,220);
 }else updateFigures();
};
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
 $('imageWidth').value=m?.width||70;$('imageFile').value='';$('imageSample').hidden=!m?.src;$('imageSample').removeAttribute('src');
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
 const layout=get('layout'),caption=$('figureCaption').value.trim();
 if(kind==='그림'&&!image){err.textContent='이미지를 선택하세요.';return}
 const item=kind==='그림'?{...image,width:+$('imageWidth').value,caption}:{rows:cells.slice(0,+$('tableRows').value).map(r=>r.slice(0,+$('tableCols').value)),caption};
 const media={...layout[2]?.media};
 if(key&&JSON.stringify(item)===JSON.stringify(media[key])){figureDialog.close();return}
 let n=1,token;do{token='【'+kind+' '+n+++'】'}while(media[token]||draft.includes(token));
 media[token]=item;
 const next=[layout[0]||'left',layout[1]||18,{...layout[2],media}];
 const size=()=>new TextEncoder().encode(JSON.stringify(next)).length;
 const end=at+(key?.length||0),after=text.slice(0,at)+token+text.slice(end);
 if(size()>600000)next[2].media=visibleLayout(next,after)[2].media;
 if(size()>600000){err.textContent='원고당 그림과 표 저장 한도(약 600KB)를 넘었습니다. 이미지 크기나 개수를 줄여 주세요.';return}
 if(!put('layout',next))return;
 before=[at,end];body.setRangeText(token,at,end,'end');figurePanel.open=true;record(kind+(key?' 수정':' 삽입'));if(previewTimer)updateFigures();figureDialog.close();
 (figurePanel.querySelector('figure[data-offset="'+at+'"]')||figurePanel).scrollIntoView({block:'center'});
};


function figureWord(lines,esc,half,files,rels){
 const layout=get('layout');
 const para=v=>'<w:p><w:pPr><w:jc w:val="'+$('align').value+'"/></w:pPr><w:r><w:rPr><w:sz w:val="'+half+'"/></w:rPr><w:t xml:space="preserve">'+esc(v)+'</w:t></w:r></w:p>';
 function block(key,m){
  const label=para(key+' '+m.caption);
  if(m.rows){
   const borders=['top','bottom','left','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="6" w:color="839DA7"/>').join('');
   const grid=m.rows[0].map(()=>'<w:gridCol w:w="'+Math.floor(8500/m.rows[0].length)+'"/>').join('');
   return '<w:tbl><w:tblPr><w:tblBorders>'+borders+'</w:tblBorders></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid>'+m.rows.map(row=>'<w:tr>'+row.map(v=>'<w:tc>'+para(v)+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'+label;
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
