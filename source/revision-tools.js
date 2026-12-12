// Compare snapshots without changing the stored edit history.
function revisionText(events, count) {
 let text='';
 for(const e of events.slice(0,count))text=text.slice(0,e.at)+e.add+text.slice(e.at+e.del);
 return text;
}
function revisionRegion(before, after) {
 const a=Array.from(before),b=Array.from(after);let start=0,end=0;
 while(start<a.length&&start<b.length&&a[start]===b[start])start++;
 while(end<a.length-start&&end<b.length-start&&a[a.length-1-end]===b[b.length-1-end])end++;
 return {prefix:a.slice(0,start).join(''),removed:a.slice(start,a.length-end).join(''),added:b.slice(start,b.length-end).join(''),suffix:end?a.slice(-end).join(''):''};
}
function revisionRuns(before,after){
 const region=revisionRegion(before,after);
 const tokens=s=>s.match(/[\p{L}\p{M}\p{N}]+|\s+|[^\s]/gu)||[];
 const a=tokens(region.removed),b=tokens(region.added),w=b.length+1;
 const runs=[];
 function push(kind,text){
  if(!text)return;
  if(runs.at(-1)?.kind===kind)runs.at(-1).text+=text;
  else runs.push({kind,text});
 }
 push('same',region.prefix);
 const coarse=(a.length+1)*w>3000000;
 if(coarse||!a.length||!b.length){push('del',region.removed);push('add',region.added)}
 else{
  const lengths=new Uint32Array((a.length+1)*w);
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--){
   const k=i*w+j;
   lengths[k]=a[i]===b[j]?1+lengths[k+w+1]:Math.max(lengths[k+w],lengths[k+1]);
  }
  let i=0,j=0;
  while(i<a.length||j<b.length){
   const k=i*w+j;
   if(i<a.length&&j<b.length&&a[i]===b[j]){push('same',a[i++]);j++}
   else if(j===b.length||(i<a.length&&lengths[k+w]>=lengths[k+1]))push('del',a[i++]);
   else push('add',b[j++]);
  }
 }
 push('same',region.suffix);
 return {runs,coarse};
}
function renderRevisionRuns(before,after,left,right){
 const {runs,coarse}=revisionRuns(before,after);
 for(const [node,side] of [[left,'del'],[right,'add']]){
  node.replaceChildren();
  for(const {kind,text} of runs){
   if(kind==='same')node.append(document.createTextNode(text));
   if(kind===side){const mark=document.createElement(kind==='add'?'ins':'del');mark.textContent=text;mark.className='proofChange';node.append(mark)}
  }
  if(!node.textContent)node.textContent='(빈 원고)';
 }
 return before===after?'두 시점의 본문이 같습니다.':Array.from(before).length+'자 → '+Array.from(after).length+'자 · 삭제는 취소선, 추가는 밑줄로 표시합니다.'+(coarse?' 변경 범위가 커서 처음부터 마지막 변경까지 묶어 표시합니다.':'');
}
function proofIssues(text,notes={}){
 const issues=[];
 const add=(label,start,quote)=>issues.push({label,start,quote});
 for(const m of text.matchAll(/[^.!?。！？\n]+[.!?。！？]*/gu)){
  const sentence=m[0].trim();
  if(Array.from(sentence).length>=80)add('긴 문장 · 두 문장으로 나눌 수 있나요?',m.index+m[0].indexOf(sentence),sentence);
 }
 for(const m of text.matchAll(/[\p{L}\p{N}]+/gu)){
  const end=m.index+m[0].length;
  if(text[end]!==' ')continue;
  const next=end+1;
  if(text.startsWith(m[0],next)&&!/^[\p{L}\p{N}]/u.test(text.slice(next+m[0].length,next+m[0].length+2)))
   add('낱말 반복 · 강조하려는 표현인가요?',m.index,text.slice(m.index,next+m[0].length));
 }
 for(const m of text.matchAll(/[^\s]( {2,})(?=\S)/gu))add('연속 공백 · 간격을 확인하세요.',m.index+m[0].length-m[1].length,m[1]);
 for(const m of text.matchAll(/〔(\d+)〕/g))if(!String(notes[m[1]]||'').trim())add('각주 내용 확인',m.index,m[0]);
 return issues.sort((a,b)=>a.start-b.start);
}
let comparisonEvents=[];
function drawRevisionComparison(){
 const from=Number($('revisionFrom').value),to=Number($('revisionTo').value);
 $('revisionSummary').textContent=renderRevisionRuns(revisionText(comparisonEvents,from),revisionText(comparisonEvents,to),$('revisionBefore'),$('revisionAfter'));
}
function openRevisionComparison(){
 stopReplay();comparisonEvents=get('edits').map(e=>({...e}));
 const label=i=>i===0?'작성 전':i+'단계 · '+new Date(comparisonEvents[i-1].time).toLocaleString('ko-KR')+' · '+comparisonEvents[i-1].kind;
 for(const id of ['revisionFrom','revisionTo'])$(id).replaceChildren(...Array.from({length:comparisonEvents.length+1},(_,i)=>new Option(label(i),String(i))));
 $('revisionFrom').value=String(pos!==null&&pos<comparisonEvents.length?pos:Math.max(0,comparisonEvents.length-1));
 $('revisionTo').value=String(comparisonEvents.length);
 $('revisionPaper').textContent=seat.selectedOptions[0]?.text||'원고';
 drawRevisionComparison();$('revisionDialog').showModal();
}
$('compareRevisions').onclick=openRevisionComparison;
$('revisionFrom').onchange=$('revisionTo').onchange=drawRevisionComparison;
$('closeRevisions').onclick=()=>$('revisionDialog').close();
for(const [id,step] of [['previousRevision',-1],['nextRevision',1]])$(id).onclick=()=>{stopReplay();pos=Math.max(0,Math.min(history.length,(pos??history.length)+step));load()};
$('replaySpeed').onchange=()=>{if(replayTimer!==null){stopReplay();$('replay').click()}};
