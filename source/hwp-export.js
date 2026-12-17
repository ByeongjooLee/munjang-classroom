// The editor and Word measure width inside the same 166 mm A4 text area.
// HWP uses 1/7200 inch units. Capture all editor state before loading WASM.
function hwpPlan(lines){
 const layout=get('layout'),rows=[],objects=[];
 const unit=Math.min(75,47056/(inlinePaper.clientWidth||paperInput.clientWidth||1));
 const px=n=>Math.round(n*unit),fontSize=px(+$('fontSize').value||18);
 for(const line of lines){
  let at=0,object;
  for(const hit of line.matchAll(figurePattern)){
   const item=figureData(hit[0],layout);
   if(!item)continue;
   if(at||hit.index)rows.push({text:line.slice(at,hit.index),object});
   const p=placement(item),maxHeight=71714-px(item.caption?40:12);
   const width=Math.max(1,Math.min(Math.round(47056*mediaWidth(item)/100),item.src?Math.floor(maxHeight/item.ratio):47056));
   const b=blocks[objects.length];
   const height=item.src?Math.max(1,Math.round(width*item.ratio)):px(item.rows.length*40);
   const x=Math.round((47056-width)*p.align/100),y=Math.min(px(p.top),Math.max(0,maxHeight-height));
   object={item,p,width,height,x,y,para:rows.length,spacing:null};
   const r=regions[objects.length+1];
   if(b?.item===item&&r&&b.fig.offsetHeight){
    const range=document.createRange();range.selectNodeContents(r.ink);
    const count=new Set(Array.from(range.getClientRects(),rect=>Math.round(rect.top))).size;
    object.spacing=Math.max(0,y+px(b.fig.offsetHeight+12)-Math.round(1.9*fontSize*count));
   }
   objects.push(object);at=hit.index+hit[0].length;
  }
  rows.push({text:line.slice(at),object});
 }
 objects.forEach((o,i)=>{
  const end=objects[i+1]?.para;
  if(!end)return;
  const room=o.y+o.height+px(o.item.caption?36:12);
  if(o.p.wrap||o.y)rows[end-1].after=o.spacing??Math.max(0,room-Math.round(1.9*fontSize*rows.slice(o.para,end).reduce((n,r)=>n+Math.max(1,Math.ceil(r.text.length*fontSize/47056)),0)));
 });
 return {rows,objects,px,fontSize,alignment:$('align').value};
}
// HWP IMAGECLIP uses the original JPEG's pixel grid, not the size on paper.
function hwpJpegSize(bytes){
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
 for(let offset=2;offset+9<bytes.length&&bytes[offset]===255;){
  const marker=bytes[offset+1],n=data.getUint16(offset+2);
  if(n<2||offset+2+n>bytes.length||marker===218)break;
  if([192,193,194].includes(marker))return [data.getUint16(offset+7),data.getUint16(offset+5)];
  offset+=2+n;
 }
 throw Error('그림의 원본 크기를 확인하지 못했습니다.');
}
function hwpPlace(doc,o,px){
 const {item:m,para,width,height,x,y,p}=o;
 const left=p.wrap&&p.side==='right'?Math.min(x,px(16)):0,right=p.wrap&&p.side==='left'?Math.min(47056-width-x,px(16)):0;
 const props={treatAsChar:false,horzRelTo:'Para',vertRelTo:'Para',horzAlign:'Left',vertAlign:'Top',horzOffset:x-left,vertOffset:y,
  textWrap:p.wrap?'Square':'TopAndBottom',restrictInPage:true,allowOverlap:false};
 if(m.caption)Object.assign(props,{hasCaption:true,captionSpacing:px(4),captionWidth:width});
 let ci,caption;
 if(m.src){
  const bytes=Uint8Array.from(atob(m.src.split(',')[1]),c=>c.charCodeAt(0));
  const [naturalWidth,naturalHeight]=hwpJpegSize(bytes);
  ci=JSON.parse(doc.insertPicture(0,para,0,'[]',bytes,width,height,naturalWidth,naturalHeight,'jpg',m.caption)).controlIdx;
  caption=JSON.parse(doc.setPictureProperties(0,para,ci,JSON.stringify({...props,outerMarginLeft:left,outerMarginRight:right,outerMarginBottom:px(12)})));
 }else{
  const cols=m.rows[0].length;
  ci=JSON.parse(doc.createTable(0,para,0,m.rows.length,cols)).controlIdx;
  const padding=Math.min(px(7),Math.floor(width/cols/6));
  const colWidth=j=>Math.round((j+1)*width/cols)-Math.round(j*width/cols);
  for(let i=0;i<m.rows.length;i++){
   const row=m.rows[i];
   for(let j=0;j<cols;j++){
    const cell=i*cols+j;
    doc.setCellProperties(0,para,ci,cell,JSON.stringify({width:colWidth(j),height:px(40),isHeader:i===0,verticalAlign:0}));
    const parts=(row[j]||'').split('\n');
    for(let k=0;k<parts.length;k++){
     if(k)doc.splitParagraphInCell(0,para,ci,cell,k-1,Array.from(parts[k-1]).length);
     const s=parts[k];if(!s)continue;
     doc.insertTextInCell(0,para,ci,cell,k,0,s);
     doc.applyCharFormatInCell(0,para,ci,cell,k,0,Array.from(s).length,JSON.stringify({fontSize:px(15),bold:i===0}));
     doc.applyParaFormatInCell(0,para,ci,cell,k,JSON.stringify({alignment:'left',lineSpacing:160}));
    }
   }
  }
  caption=JSON.parse(doc.setTableProperties(0,para,ci,JSON.stringify({...props,outerLeft:left,outerRight:right,outerTop:0,outerBottom:px(12),
   paddingLeft:padding,paddingRight:padding,paddingTop:px(7),paddingBottom:px(7),pageBreak:1,repeatHeader:true})));
 }
 // rhwp 0.9.1 addresses table captions as a special cell, picture captions as cell 0.
 if(m.caption)doc.insertTextInCell(0,para,ci,m.src?0:65534,0,caption.captionCharOffset,' '+m.caption);
}
// The WASM object setters expose wrap mode but not which side may contain text.
// Set that field in the intermediate HWPX, then serialize a native binary HWP.
async function hwpFlowDocument(Doc,bytes,objects){
 const archive=Object.create(null);
 await templateParts(bytes,false,archive);
 delete archive['META-INF/rhwp-hwp5-origin'];
 const path='Contents/section0.xml';
 const xml=new DOMParser().parseFromString(new TextDecoder().decode(archive[path]),'application/xml');
 const figures=Array.from(xml.getElementsByTagName('*')).filter(el=>['pic','tbl'].includes(el.localName));
 if(figures.length!==objects.length||xml.getElementsByTagName('parsererror').length)throw Error('한글 문서의 그림과 표를 확인할 수 없습니다.');
 figures.forEach((el,i)=>{
  const {p,item}=objects[i];
  if(el.localName!==(item.src?'pic':'tbl'))throw Error('한글 문서의 자료 순서를 확인하세요.');
  el.setAttribute('textFlow',!p.wrap?'BOTH_SIDES':p.side==='left'?'RIGHT_ONLY':'LEFT_ONLY');
  const run=el.parentNode,paragraph=run.parentNode;
  const first=Array.from(paragraph.children).find(r=>r.localName==='run'&&Array.from(r.children).some(c=>c.localName==='t'));
  if(first)first.insertBefore(el,Array.from(first.children).find(c=>c.localName==='t'));
 });
 archive[path]=new XMLSerializer().serializeToString(xml);
 return new Doc(new Uint8Array(await zipText(archive).arrayBuffer()));
}
async function hwpExport(Doc,plan){
 const {rows,objects,px,fontSize,alignment}=plan,doc=Doc.createEmpty();
 let converted;
 try{
  doc.createBlankDocument();
  doc.beginBatch();
  if(objects.length)doc.setPageDef(0,JSON.stringify({width:59528,height:84186,marginLeft:6236,marginRight:6236,marginTop:6236,marginBottom:6236,marginHeader:0,marginFooter:0}));
  // A table creates one trailing paragraph. Allocate all anchors before inserting text.
  const count=rows.length-objects.filter(o=>o.item.rows&&o.para<rows.length-1).length;
  for(let i=1;i<count;i++)doc.splitParagraph(0,i-1,0);
  for(const o of objects)hwpPlace(doc,o,px);
  rows.forEach(({text,after},i)=>{
   if(text)doc.insertText(0,i,0,text);
   if(!objects.length)return;
   if(text)doc.applyCharFormat(0,i,0,Array.from(text).length,JSON.stringify({fontSize}));
   doc.applyParaFormat(0,i,JSON.stringify({alignment,lineSpacing:190,spacingAfter:2*(after||0)}));
  });
  doc.endBatch();
  if(objects.length)converted=await hwpFlowDocument(Doc,doc.exportHwpx(),objects);
  const bytes=(converted||doc).exportHwp();
  if(bytes[0]!==208||bytes[1]!==207)throw Error('잘못된 한글 파일');
  const check=new Doc(bytes);
  try{
   if(check.getParagraphCount(0)<rows.length)throw Error('문단 저장을 확인할 수 없습니다.');
   if(objects.length){
    const saved=JSON.parse(check.getControls()).filter(c=>c.ctrlId==='tbl'||c.ctrlId==='gso');
    if(saved.length!==objects.length||objects.some((o,i)=>saved[i].ctrlId!==(o.item.src?'gso':'tbl')||saved[i].para!==o.para))throw Error('그림과 표의 저장 위치를 확인할 수 없습니다.');
   }
  }finally{check.free()}
  return new Blob([bytes],{type:'application/x-hwp'});
 }finally{converted?.free();doc.free()}
}
