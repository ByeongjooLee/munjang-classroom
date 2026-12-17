// Document text stays in the browser until the teacher confirms publication.
async function readTemplateFile(file,output={}){
 if(file.size>5*1024*1024)throw Error('5MB 이하 문서를 선택하세요.');
 const bytes=new Uint8Array(await file.arrayBuffer()),decode=data=>new TextDecoder('utf-8',{fatal:true}).decode(data);
 let text;
 if(/\.txt$/i.test(file.name))text=decode(bytes);
 else if(/\.(docx|hwpx)$/i.test(file.name)){
  const word=/\.docx$/i.test(file.name);
  const parts=await templateParts(bytes,word);
  output.blocks=documentSheet(parts,word);text=sheetText(output.blocks);
 }else throw Error('한글은 HWPX, 워드는 DOCX로 저장한 뒤 올려 주세요. UTF-8 TXT도 지원합니다.');
 text=text.replace(/\r\n?/g,'\n').trim();
 if(!text||text.includes('\0'))throw Error('문서에서 읽을 수 있는 본문을 찾지 못했습니다.');
 if(text.length>20000)throw Error('양식은 20,000자까지 가능합니다. 문서를 줄여 다시 올려 주세요.');
 if(!output.blocks)output.blocks=textSheet(text);
 if(JSON.stringify(output.blocks).length>180000)throw Error('양식이 복잡합니다. 표 또는 서식을 줄여 주세요.');
 return text;
}
async function templateParts(bytes,word,archive=null){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 const invalid=()=>{throw Error('문서 형식 또는 압축 상태를 확인하세요. 암호가 없는 DOCX·HWPX 파일이어야 합니다.')};
 let end=bytes.length-22;
 while(end>=0&&end>=bytes.length-65557&&u32(end)!==0x06054b50)end--;
 if(end<0||u32(end)!==0x06054b50||u16(end+10)>4096)invalid();
 const entries=[];
 let remaining=8*1024*1024;
 for(let i=0,p=u32(end+16);i<u16(end+10);i++){
  if(u32(p)!==0x02014b50)invalid();
  const len=u16(p+28),name=new TextDecoder().decode(bytes.subarray(p+46,p+46+len));
  const match=word?name.match(/^word\/document\.xml$/i):name.match(/^Contents\/section(\d+)\.xml$/i);
  const style=word?/^word\/styles\.xml$/i.test(name):/^Contents\/header\.xml$/i.test(name);
  if(archive||match||style){
   const at=u32(p+42),method=u16(p+10),size=u32(p+24),packed=u32(p+20);
   if((u16(p+8)&1)||![0,8].includes(method)||u32(at)!==0x04034b50||entries.length>=(archive?4096:100))invalid();
   remaining-=size;
   if(remaining<0)throw Error('문서 구조가 너무 큽니다. 본문만 TXT로 저장해 주세요.');
   const start=at+30+u16(at+26)+u16(at+28);
   if(start+packed>end)invalid();
   entries.push({name,style,order:Number(match?.[1]||0),size,method,data:bytes.subarray(start,start+packed),crc:u32(p+16)});
  }
  p+=46+len+u16(p+30)+u16(p+32);
 }
 if(!entries.length)invalid();
 const parts=[];
 for(const entry of entries.sort((a,b)=>a.order-b.order)){
  let data=entry.data;
  if(entry.method===8){
   const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   data=new Uint8Array(entry.size);
   let offset=0;
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    if(offset+value.length>data.length){await reader.cancel();invalid()}
    data.set(value,offset);offset+=value.length;
   }
   if(offset!==entry.size)invalid();
  }
  let crc=-1;
  for(const byte of data){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  if(data.length!==entry.size||(~crc>>>0)!==entry.crc)invalid();
  if(archive)archive[entry.name]=data;else if(entry.style)parts.styles=data;else parts.push(data);
 }
 return parts;
}
function templateUpload(form,title,prompt,submit){
 const group=courseEl('fieldset',undefined,form);
 prompt.parentElement.after(group);
 group.className='templateUpload';
 courseEl('legend','과제 양식 · 선택 사항',group);
 const file=courseEl('input',undefined,courseEl('label','문서 불러오기 ',group));
 file.type='file';file.accept='.docx,.hwpx,.txt';
 courseEl('small','DOCX · HWPX · UTF-8 TXT, 최대 5MB. 표와 문단을 불러옵니다. 빈 칸과 [[답변]]은 답변 칸이 됩니다. 그림·복잡한 배치·일부 글꼴은 달라질 수 있으니 배포 전 확인하세요.',group);
 const status=courseEl('p','',group);status.setAttribute('role','status');
 const preview=courseEl('textarea',undefined,courseEl('label','배포할 양식 미리보기 · 수정 가능',group));
 preview.maxLength=20000;preview.rows=6;preview.placeholder='1. 글의 핵심 주장을 쓰세요.\n[[답변]]';
 const insert=courseEl('button','답변 칸 넣기',group),clear=courseEl('button','양식 비우기',group);
 insert.type=clear.type='button';
 const design=courseEl('div',undefined,group);
 let fromFile=false;
 function refresh(){
  if(!fromFile)preview.sheet=textSheet(preview.value);
  const plain=sheetText(preview.sheet);
  if(fromFile)preview.value=plain;
  const count=plain.split(answerToken).length-1;
  status.textContent=plain.length+' / 20,000자 · 답변 칸 '+count+'개';
  design.hidden=!plain&&!fromFile;
  preview.parentElement.hidden=insert.hidden=fromFile;
  preview.dataset.uploaded=String(fromFile);
  if(fromFile&&!count)status.textContent+=' · ＋를 눌러 답변 칸을 지정하세요.';
  renderSheet(design,preview.sheet,{design:()=>{
   if(!fromFile)preview.value=sheetText(preview.sheet);
   refresh();
  }});
 }
 refresh();
 preview.oninput=refresh;
 insert.onclick=()=>{if(preview.value.length-preview.selectionEnd+preview.selectionStart+6>20000){status.textContent='양식은 20,000자까지 가능합니다.';return}preview.setRangeText('[[답변]]',preview.selectionStart,preview.selectionEnd,'end');preview.focus();refresh()};
 clear.onclick=()=>{fromFile=false;file.value=preview.value='';refresh()};
 file.onchange=async()=>{
  const f=file.files[0];if(!f)return;
  if(preview.value.trim()&&!confirm('현재 양식을 선택한 문서 내용으로 바꿀까요?')){file.value='';return}
  submit.disabled=file.disabled=preview.disabled=insert.disabled=clear.disabled=true;status.textContent='본문을 읽고 있습니다.';
  try{
   const output={};
   preview.value=await readTemplateFile(f,output);
   preview.sheet=output.blocks;fromFile=true;
   if(!title.value)title.value=f.name.replace(/\.[^.]+$/,'').slice(0,120);
   if(!prompt.value)prompt.value='양식의 문항을 읽고 답변을 작성하세요.';
   refresh();
  }catch(e){file.value='';status.textContent=e instanceof TypeError||e instanceof RangeError?'파일을 읽지 못했습니다. UTF-8 TXT나 암호 없는 DOCX·HWPX를 확인해 주세요.':e.message}
  finally{submit.disabled=file.disabled=preview.disabled=insert.disabled=clear.disabled=false}
 };
 courseEl('small','＋로 답변 칸을 추가하고 ×로 해제하세요. 학생은 답변 칸만 수정할 수 있습니다. 양식이 맞는지 확인한 뒤 배포하세요.',group);
 return preview;
}
const templatePanel=document.createElement('section');
templatePanel.className='templatePanel';templatePanel.hidden=true;
templatePanel.innerHTML='<strong>과제 양식</strong><small id="templateProgress"></small><div id="templateStudent"><button type="button" id="nextAnswer">다음 답변 칸</button> <small>입력 과정은 교수자가 볼 수 있습니다.</small></div><div id="templateTeacher"><button type="button" id="templatePlay">입력 과정 재생</button> <button type="button" id="templateLive">최신 원고</button> <button type="button" id="templateCompare">원본과 비교</button><input aria-label="양식 이후 편집 단계" type="range" id="templateStep" min="1"></div>';
body.closest('article').querySelector('h1+p').after(templatePanel);
$('templateStep').oninput=()=>{stopReplay();pos=Number($('templateStep').value);load()};
$('templateLive').onclick=()=>$('live').click();
$('templatePlay').onclick=()=>{$('replay').click();syncTemplatePlay()};
function syncTemplatePlay(){
 if(!templatePanel.hidden)$('templatePlay').textContent=$('replay').textContent==='재생 일시정지'?'재생 일시정지':'입력 과정 재생';
}
new MutationObserver(syncTemplatePlay).observe($('replay'),{childList:true});
$('templateCompare').onclick=()=>{
 stopReplay();
 const dialog=courseEl('dialog',undefined,document.body);
 dialog.className='templateDiff';
 courseEl('h2','과제 양식과 현재 단계 비교',dialog);
 const close=courseEl('button','닫기',dialog);close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 const info=courseEl('p','',dialog),columns=courseEl('div',undefined,dialog);
 columns.className='revisionColumns';
 const make=label=>{const area=courseEl('section',undefined,columns);courseEl('h3',label,area);return courseEl('pre',undefined,area)};
 info.textContent=renderRevisionRuns(history[0].add,draft,make('교수자 양식'),make('선택한 단계'));
 dialog.showModal();
};
function selectAnswer(from){
 if(history[0]?.sheet)return focusAnswer(true);
 const marker='[[답변]]',at=body.value.indexOf(marker,from);
 if(at<0&&from)return selectAnswer(0);
 if(at<0)return;
 body.focus({preventScroll:true});body.setSelectionRange(at,at+marker.length);
 body.scrollIntoView({block:'center'});
}
$('nextAnswer').onclick=()=>history[0]?.sheet?focusAnswer():selectAnswer(body.selectionEnd);
function drawTemplate(){
 const active=history[0]?.kind==='과제 양식';
 templatePanel.hidden=!active;
 if(!active){drawSheet();return}
 syncTemplatePlay();
 $('templateTeacher').hidden=!teacher;$('templateStudent').hidden=teacher;
 const step=pos??history.length,event=history[step-1],count=Math.max(0,step-1);
 $('templateStep').max=history.length;$('templateStep').value=Math.max(step,1);
 $('templatePlay').disabled=$('templateStep').disabled=history.length<2;
 $('nextAnswer').hidden=!draft.includes('[[답변]]');
 const added=draft.length-provenance.reduce((n,m)=>n+(m===-3),0);
 $('templateProgress').textContent='양식 제외 '+added+'자 · '+(teacher?'편집 '+count+' / '+(history.length-1)+'단계'+(count?' · '+new Date(event.time).toLocaleString('ko-KR')+' · '+event.kind:''):'남은 답변 칸 '+(draft.match(/\[\[답변\]\]/g)||[]).length+'개');
 drawSheet();
}
