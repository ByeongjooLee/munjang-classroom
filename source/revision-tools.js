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
let comparisonEvents=[];
function drawRevisionComparison(){
 const from=Number($('revisionFrom').value),to=Number($('revisionTo').value);
 const a=revisionText(comparisonEvents,from),b=revisionText(comparisonEvents,to),diff=revisionRegion(a,b);
 for(const [id,changed] of [['revisionBefore',diff.removed],['revisionAfter',diff.added]]){
  const el=$(id);el.replaceChildren(document.createTextNode(diff.prefix));
  if(changed){const mark=document.createElement('mark');mark.textContent=changed;el.append(mark)}
  el.append(document.createTextNode(diff.suffix));
  if(!el.textContent)el.textContent='(빈 원고)';
 }
 $('revisionSummary').textContent=a===b?'두 시점의 본문이 같습니다.':Array.from(a).length+'자 → '+Array.from(b).length+'자 · 처음 달라진 곳부터 마지막 달라진 곳까지 표시합니다.';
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
