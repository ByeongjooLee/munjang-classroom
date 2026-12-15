// Extract only the supported document properties. Never import author HTML or URLs.
function parseSheetXml(xml){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('지원하지 않는 XML 문서입니다.');
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.querySelector('parsererror'))throw Error('문서 본문을 읽지 못했습니다.');
 return doc;
}
function textSheet(text){
 return text.split('\n').map(line=>({tag:'p',children:sheetRuns([{tag:'run',text:line}])}));
}
function sheetRuns(runs){
 const full=runs.map(r=>r.text).join('');
 const result=[];let offset=0,skip=0,next=full.indexOf(answerToken);
 for(const r of runs){
  const end=offset+r.text.length;
  let i=Math.max(offset,skip);
  while(next!==-1&&next<end){
   if(next>i)result.push({...r,text:full.slice(i,next)});
   result.push({tag:'answer',style:r.style});
   i=skip=next+answerToken.length;next=full.indexOf(answerToken,skip);
  }
  if(i<end)result.push({...r,text:full.slice(i,end)});
  offset=end;
 }
 return result;
}
function documentSheet(parts,word){
 const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const styles=parts.styles?parseSheetXml(decode(parts.styles)):null;
 const many=(n,k)=>Array.from(n?.getElementsByTagNameNS('*',k)||[]);
 const one=(n,k)=>many(n,k)[0],children=(n,k)=>Array.from(n?.children||[]).filter(v=>v.localName===k);
 const attr=(n,k='val')=>Array.from(n?.attributes||[]).find(a=>a.localName===k)?.value;
 const on=n=>!!n&&!['false','0','none','NONE'].includes(attr(n));
 const index=(name,key='id')=>new Map(many(styles,name).map(n=>[attr(n,key),n]));
 const chars=index('charPr'),paras=index('paraPr'),fills=index('borderFill'),fonts=index('font'),named=index('style','styleId');
 const color=v=>/^#?[a-f\d]{6}$/i.test(v||'')?'#'+v.replace('#',''):undefined;
 const unit=word?15:75;
 const px=(value,scale=unit)=>Number(value)>0?Math.round(Number(value)/scale*100)/100+'px':undefined;
 function font(n){
  if(!n)return {};
  const face=word?(attr(one(n,'rFonts'),'eastAsia')||attr(one(n,'rFonts'),'ascii')):attr(fonts.get(attr(one(n,'fontRef'),'hangul')),'face');
  const out={fontFamily:face,fontSize:word?px(attr(one(n,'sz')),1.5):px(attr(n,'height')),color:color(word?attr(one(n,'color')):attr(n,'textColor'))};
  if(on(one(n,word?'b':'bold')))out.fontWeight='bold';
  if(on(one(n,word?'i':'italic')))out.fontStyle='italic';
  if(word?on(one(n,'u')):attr(one(n,'underline'),'type')&&attr(one(n,'underline'),'type')!=='NONE')out.textDecoration='underline';
  return Object.fromEntries(Object.entries(out).filter(([,v])=>v));
 }
 function para(p){
  const prop=word?one(p,'pPr'):paras.get(attr(p,'paraPrIDRef'));
  const base=word?named.get(attr(one(prop,'pStyle'))):null;
  const align=(word?attr(one(prop,'jc'))||attr(one(base,'jc')):attr(one(prop,'align'),'horizontal'))?.toLowerCase();
  const space=one(prop,'spacing');
  const style={...font(one(base,'rPr')),...font(one(prop,'rPr')),textAlign:align==='both'?'justify':align,marginTop:px(attr(space,'before')),marginBottom:px(attr(space,'after'))};
  const runs=[];
  function collect(n,s,depth){
   if(depth>75)throw Error('복잡한 문서 구조입니다.');
   if(['del','moveFrom','footNote','endNote','header','footer','memo','drawing','pic','script','tbl','pPr','rPr','linesegarray'].includes(n.localName))return;
   if(['r','run'].includes(n.localName))s=font(word?one(n,'rPr'):chars.get(attr(n,'charPrIDRef')));
   if(n.nodeType===3&&n.parentNode.localName==='t')runs.push({tag:'run',text:n.nodeValue,style:s});
   else if(['br','cr','lineBreak','tab'].includes(n.localName))runs.push({tag:'run',text:n.localName==='tab'?'\t':'\n',style:s});
   else for(const c of n.childNodes)collect(c,s,depth+1);
  }
  collect(p,{},0);
  return {tag:'p',style,children:sheetRuns(runs)};
 }
 function borderStyle(edge){
  if(!edge)return;
  const type=attr(edge,word?'val':'type')?.toLowerCase();
  if(['none','nil'].includes(type))return 'none';
  const size=word?Number(attr(edge,'sz'))/6:parseFloat(attr(edge,'width'))*3.78;
  return Math.min(9,Math.max(1,Math.round(size||1)))+'px '+({double:'double',dashed:'dashed',dash:'dashed',dotted:'dotted',dot:'dotted'}[type]||'solid')+' '+(color(attr(edge,'color'))||'#333333');
 }
 function table(n,depth){
  const rows=[],widths=children(one(n,'tblGrid'),'gridCol').map(c=>Number(attr(c,'w'))||0);
  const defaults=one(children(n,'tblPr')[0],'tblBorders');
  const active=new Map();
  for(const row of children(n,'tr')){
   let col=0;const cells=[];
   for(const cell of children(row,'tc')){
    const prop=word?children(cell,'tcPr')[0]:cell,span=one(prop,'cellSpan');
    const x=Number(word?attr(one(prop,'gridSpan')):attr(span,'colSpan'))||1;
    const merge=one(prop,'vMerge');
    if(word&&merge&&attr(merge)!=='restart'&&active.has(col)){
     active.get(col).rows++;col+=x;continue;
    }
    const dim=one(prop,'cellSz'),fill=fills.get(attr(cell,'borderFillIDRef')),v=attr(one(prop,'vAlign'))||attr(one(prop,'subList'),'vertAlign');
    const style={backgroundColor:color(word?attr(one(prop,'shd'),'fill'):attr(one(fill,'winBrush'),'faceColor')),
     verticalAlign:v?.toLowerCase()==='center'?'middle':v?.toLowerCase(),
     height:px(word?attr(one(row,'trHeight')):attr(dim,'height'))};
    for(const side of ['top','bottom','left','right']){
     const edge=word?(one(one(prop,'tcBorders'),side)||one(defaults,side)||one(defaults,['left','right'].includes(side)?'insideV':'insideH')):one(fill,side+'Border');
     style['border'+side[0].toUpperCase()+side.slice(1)]=borderStyle(edge);
    }
    if(!word)col=Number(attr(one(cell,'cellAddr'),'colAddr')??col);
    if(x===1&&!widths[col]&&col>=0&&col<100)widths[col]=Number(word?attr(one(prop,'tcW'),'w'):attr(dim,'width'))||0;
    const content=blocks(cell,depth+1);
    if(!sheetText(content).trim()){
     if(!content.length)content.push({tag:'p',children:[]});
     const target=content.find(b=>b.tag==='p');
     if(target)target.children=[{tag:'answer',style:target.children[0]?.style}];
    }
    const c={tag:'td',cols:x,rows:Number(attr(span,'rowSpan'))||1,style,children:content};
    if(merge)active.set(col,c);else active.delete(col);
    cells.push(c);col+=x;
   }
   rows.push({tag:'tr',children:cells});
  }
  return {tag:'table',widths,children:rows};
 }
 function blocks(root,depth=0){
  if(depth>75)throw Error('복잡한 문서 구조입니다.');
  const out=[];
  for(const child of root.children){
   const tag=child.localName;
   if(tag==='tbl')out.push(table(child,depth));
   else if(tag==='p'){
    const item=para(child),tables=many(child,'tbl').filter(t=>{let par=t.parentNode;while(par&&par!==child){if(par.localName==='tbl')return false;par=par.parentNode}return true});
    if(item.children.length||!tables.length)out.push(item);
    for(const t of tables)out.push(table(t,depth));
   }else if(['body','sdt','sdtContent','customXml','subList','ins'].includes(tag))out.push(...blocks(child,depth+1));
  }
  return out;
 }
 return parts.flatMap(bytes=>blocks(parseSheetXml(decode(bytes)).documentElement));
}
function applySheetStyle(el,s={}){
 for(const [key,value] of Object.entries(s||{})){
  if(typeof value!=='string')continue;
  if((['color','backgroundColor'].includes(key)&&/^#[0-9a-f]{6}$/i.test(value))||
   (key==='fontFamily'&&/^[\w가-힣 -]{1,60}$/.test(value))||
   (['height','marginTop','marginBottom','fontSize'].includes(key)&&/^\d{1,3}(\.\d+)?px$/.test(value))||
   (/^border(Left|Top|Right|Bottom)$/.test(key)&&/^(none|[1-9]px (solid|dashed|dotted|double) #[a-f\d]{6})$/i.test(value))||
   ({textAlign:['left','center','right','justify'],verticalAlign:['top','middle','bottom'],fontWeight:['bold'],fontStyle:['italic'],textDecoration:['underline']})[key]?.includes?.(value))el.style[key]=value;
 }
}
function renderSheet(root,form,{design,edit,answers=[]}={}){
 root.replaceChildren();root.classList.add('formPage');
 const fields=[];
 let index=0;
 function build(parent,n,siblings){
  if(n.tag==='run'){
   const span=courseEl('span',n.text,parent);applySheetStyle(span,n.style);return;
  }
  if(n.tag==='answer'){
   const number=index++;
   if(design){
    const remove=courseEl('button','답변 '+index+' ×',parent);remove.type='button';remove.title='답변 칸 해제';
    remove.onclick=()=>{siblings.splice(siblings.indexOf(n),1);design()};return;
   }
   const field=courseEl(edit?'textarea':'span',undefined,parent);
   field.className='sheetAnswer';field.setAttribute('aria-label','답변 '+index);applySheetStyle(field,n.style);
   if(edit){
    field.rows=1;field.maxLength=20000;field.placeholder='답변 '+index;field.value=answers[number]||'';
    bindAnswer(field,number);
   }else field.textContent=answers[number]||'';
   fields.push(field);return;
  }
  const el=courseEl(n.tag==='p'?'div':n.tag,undefined,parent);
  applySheetStyle(el,n.style);
  if(n.tag==='td'){
   el.colSpan=Math.min(100,Math.max(1,Number(n.cols)||1));el.rowSpan=Math.min(300,Math.max(1,Number(n.rows)||1));
  }
  if(n.tag==='table'&&Array.isArray(n.widths)&&n.widths.length&&n.widths.every(w=>Number.isFinite(w)&&w>0)){
   const group=courseEl('colgroup',undefined,el),total=n.widths.reduce((a,b)=>a+b,0);
   for(const width of n.widths)courseEl('col',undefined,group).style.width=(100*width/total)+'%';
  }
  if(n.tag==='p')el.className='sheetLine';
  for(const child of n.children)build(el,child,n.children);
  if(n.tag==='p'&&design&&!n.children.some(c=>c.tag==='answer')){
   const button=courseEl('button','＋',el);button.type='button';button.title='여기에 답변 칸 추가';button.setAttribute('aria-label',el.textContent.slice(0,30)+' 답변 칸 추가');
   button.onclick=()=>{n.children.push({tag:'answer'});design()};
  }
 }
 for(const block of form)build(root,block,form);
 return fields;
}
const sheetRoot=document.createElement('div');
body.closest('.paperInput').before(sheetRoot);sheetRoot.hidden=true;
const sheetCache={};
let sheetPaper='',sheetFields=[],fieldRanges=[],sheetIndex=-1;
function resizeAnswer(field){
 field.style.height='auto';field.style.height=(field.scrollHeight+4)+'px';
}
function bindAnswer(field,slot){
 const id=seat.value;
 function mirror(){
  const r=fieldRanges[slot];if(id!==seat.value||!r)return;
  sheetIndex=slot;
  range=[r.at+field.selectionStart,r.at+field.selectionEnd];
  body.setSelectionRange(...range);
 }
 field.onfocus=field.onselect=field.onkeyup=field.onmouseup=mirror;
 field.oncompositionstart=()=>{composing=true};
 field.oncompositionend=()=>{composing=false;write('한글 조합')};
 field.oninput=e=>write(e.inputType==='insertFromPaste'?'붙여넣기':e.isComposing?'한글 조합':e.inputType?.startsWith('delete')?'삭제':'입력');
 function write(kind){
  if(id!==seat.value||teacher||!field.isConnected)return;
  const r=fieldRanges[slot],old=draft.slice(r.at,r.at+r.size);
  if(locked||pos!==null){field.value=r.empty?'':old;return}
  const now=field.value||answerToken;
  if(old===now&&r.empty===!field.value)return;
  let start=0,tail=0;
  if(!r.empty&&field.value){
   while(start<Math.min(old.length,now.length)&&old[start]===now[start])start++;
   while(tail<Math.min(old.length,now.length)-start&&old.at(-1-tail)===now.at(-1-tail))tail++;
  }
  const event={at:r.at+start,del:old.length-start-tail,add:now.slice(start,now.length-tail),slot,blank:!field.value,kind,time:Date.now()};
  history.push(event);apply(event);body.value=draft;put('edits',history);
  if(!composing&&get('correction').length)showCorrection();
  draw();mirror();resizeAnswer(field);
 }
}
function drawSheet(){
 const form=history[0]?.sheet;
 document.body.classList.toggle('lockedForm',!!form);
 sheetRoot.hidden=!form;
 if(!form){if(sheetPaper){sheetPaper='';sheetFields=[];sheetCache.events=sheetCache.seed=null;sheetRoot.replaceChildren()}return}
 body.readOnly=true;
 fieldRanges=sheetState(history,pos??history.length,sheetCache);
 const key=seat.value+':'+teacher;
 if(sheetPaper!==key){
  sheetPaper=key;sheetIndex=-1;
  sheetFields=renderSheet(sheetRoot,form,{edit:!teacher});
  requestAnimationFrame(()=>sheetFields.forEach(f=>{if(f.tagName==='TEXTAREA')resizeAnswer(f)}));
 }
 let empty=0;
 sheetFields.forEach((field,i)=>{
  const r=fieldRanges[i],value=r.empty?'':draft.slice(r.at,r.at+r.size);
  if(!value.trim())empty++;
  if(teacher){
   field.replaceChildren();
   for(let start=0;start<value.length;){
    let end=start+1;
    const mark=provenance[r.at+start];
    while(end<value.length&&provenance[r.at+end]===mark)end++;
    const run=courseEl('span',value.slice(start,end),field);
    if(mark===-1||mark===-2)run.className=mark===-1?'source-red':'source-purple';
    start=end;
   }
   field.classList.toggle('recentAnswer',history[(pos??history.length)-1]?.slot===i);
  }else if(field.value!==value&&!composing){field.value=value;resizeAnswer(field)}
 });
 $('nextAnswer').hidden=!sheetFields.length;
 if(!teacher)$('templateProgress').textContent='답변 '+(sheetFields.length-empty)+' / '+sheetFields.length+'개';
}
function focusAnswer(first=false){
 const i=first?0:(sheetIndex+1)%sheetFields.length;
 const field=sheetFields[i];if(!field)return;
 field.focus({preventScroll:true});field.scrollIntoView({block:'center'});
}
function showSheetSnapshot(parent,sheet,answers){
 const details=courseEl('details',undefined,parent);details.open=true;
 courseEl('summary','제출 양식 보기',details);
 renderSheet(courseEl('div',undefined,details),sheet,{answers});
}
// Export the fixed structure without carrying embedded files or original document metadata.
function sheetWordXml(form,answers,esc){
 let index=0;
 const hex=c=>/^#[\da-f]{6}$/i.test(c)?c.slice(1):'';
 function paragraph(p){
  const align={left:'left',right:'right',center:'center',justify:'both'}[p.style?.textAlign]||'left';
  const runs=p.children.map(r=>{
   const s={...p.style,...r.style},size=Math.round(parseFloat(s.fontSize)*1.5);
   const face=/^[\w가-힣 -]{1,60}$/.test(s.fontFamily||'')?s.fontFamily:'';
   const props=[face&&'<w:rFonts w:eastAsia="'+face+'" w:ascii="'+face+'"/>',s.fontWeight==='bold'&&'<w:b/>',s.fontStyle==='italic'&&'<w:i/>',hex(s.color)&&'<w:color w:val="'+hex(s.color)+'"/>',size>0&&size<500&&'<w:sz w:val="'+size+'"/>',s.textDecoration==='underline'&&'<w:u w:val="single"/>'].filter(Boolean).join('');
   const value=r.tag==='answer'?(answers[index++]||''):r.text;
   return '<w:r><w:rPr>'+props+'</w:rPr>'+value.split('\n').map(line=>'<w:t xml:space="preserve">'+esc(line)+'</w:t>').join('<w:br/>')+'</w:r>';
  });
  return '<w:p><w:pPr><w:jc w:val="'+align+'"/></w:pPr>'+runs.join('')+'</w:p>';
 }
 function table(t){
  const carry=new Map(),rows=[];
  let count=1;
  for(const row of t.children){
   let pos=0;const cells=[];
   function emit(c,continued){
    const cols=Math.max(1,Math.min(Number(c.cols)||1,100)),span=Math.max(1,Math.min(Number(c.rows)||1,300));
    const s=c.style||{},fill=hex(s.backgroundColor),height=Math.round(parseFloat(s.height)*15);
    if(!continued&&span>1)carry.set(pos,{c,left:span-1});
    const props=(cols>1?'<w:gridSpan w:val="'+cols+'"/>':'')+(continued?'<w:vMerge/>':span>1?'<w:vMerge w:val="restart"/>':'')+(fill?'<w:shd w:fill="'+fill+'"/>':'');
    const content=continued?'<w:p/>':blocks(c.children);
    cells.push({height,xml:'<w:tc><w:tcPr>'+props+'</w:tcPr>'+content+(content.endsWith('</w:p>')?'':'<w:p/>')+'</w:tc>'});
    pos+=cols;
   }
   function advance(){
    while(carry.has(pos)){const item=carry.get(pos);if(--item.left===0)carry.delete(pos);emit(item.c,true)}
   }
   for(const c of row.children){advance();emit(c,false)}
   advance();count=Math.max(count,pos);
   const height=Math.max(0,...cells.map(c=>c.height||0));
   rows.push('<w:tr>'+(height>0&&height<20000?'<w:trPr><w:trHeight w:val="'+height+'"/></w:trPr>':'')+cells.map(c=>c.xml).join('')+'</w:tr>');
  }
  const sizes=Array.from({length:count},(_,i)=>Number(t.widths?.[i])||1),total=sizes.reduce((a,b)=>a+b,0);
  const grid=sizes.map(v=>'<w:gridCol w:w="'+Math.round(v*9000/total)+'"/>').join('');
  const borders=['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="5" w:color="444444"/>').join('');
  return '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+borders+'</w:tblBorders></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid>'+rows.join('')+'</w:tbl>';
 }
 function blocks(nodes){return nodes.map(n=>n.tag==='table'?table(n):paragraph(n)).join('')}
 return blocks(form);
}
