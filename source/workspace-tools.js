// BEGIN WORKSPACE TOOLS
function datedRevisions(events){
 const days=new Map(),format=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
 events.forEach((e,i)=>{const day=Number.isFinite(e.time)&&!isNaN(new Date(e.time))?format.format(new Date(e.time)):'날짜 없음';days.set(day,i+1)});
 return [...days].sort((a,b)=>a[0].localeCompare(b[0]));
}
function openDailyRevisions(){
 openRevisionComparison();
 const days=datedRevisions(comparisonEvents),options=[['작성 전',0],...days.map(([day,count])=>[day+' 마지막 저장',count])];
 for(const id of ['revisionFrom','revisionTo'])$(id).replaceChildren(...options.map(([label,count])=>new Option(label,String(count))));
 $('revisionFrom').value=String(options[Math.max(0,options.length-2)][1]);$('revisionTo').value=String(options.at(-1)[1]);
 $('revisionPaper').textContent=(seat.selectedOptions[0]?.text||'원고')+' · 날짜별 비교 (한국 시각)';drawRevisionComparison();
}
const writingTools=document.createElement('div');writingTools.className='workspaceTools';document.querySelector('nav').append(writingTools);
function workspaceButton(text,fn){const b=document.createElement('button');b.textContent=text;b.type='button';b.onclick=fn;writingTools.append(b);return b}
workspaceButton('날짜별 원고 변화',()=>{if(seat.value)openDailyRevisions()});
let a4Enabled=false;
function sizeWritingPaper(){
 if(!a4Enabled)return;
 body.style.height='auto';body.style.height=Math.max(956,body.scrollHeight)+'px';paint();
}
const a4Button=workspaceButton('A4 경계 보기',()=>{
 a4Enabled=!a4Enabled;document.body.classList.toggle('a4Guide',a4Enabled);a4Button.textContent=a4Enabled?'A4 경계 숨기기':'A4 경계 보기';a4Button.setAttribute('aria-pressed',String(a4Enabled));
 if(a4Enabled)sizeWritingPaper();else{body.style.height='';paint()}
});
body.addEventListener('input',()=>requestAnimationFrame(sizeWritingPaper));
window.addEventListener('resize',()=>requestAnimationFrame(sizeWritingPaper));
const pageHint=document.createElement('p');pageHint.className='a4Hint';pageHint.textContent='A4·사방 여백 22mm 기준의 본문 예상 경계입니다. 제목·각주와 인쇄 설정에 따라 실제 페이지 수는 달라질 수 있습니다.';body.parentElement.before(pageHint);
function toggleBigWriting(){if(teacher)overview(false);document.body.classList.toggle('focusWriting');bigButton.textContent=document.body.classList.contains('focusWriting')?'큰 창 닫기':'큰 창으로 쓰기';requestAnimationFrame(()=>{sizeWritingPaper();paint();body.focus()})}
const bigButton=workspaceButton('큰 창으로 쓰기',toggleBigWriting);
const exitBig=document.createElement('button');exitBig.className='writingExit';exitBig.textContent='큰 창 닫기 (Esc)';exitBig.onclick=toggleBigWriting;body.closest('article').prepend(exitBig);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('focusWriting')&&!document.querySelector('dialog[open]')){e.preventDefault();toggleBigWriting()}});
workspaceButton('이 원고를 휴지통으로',async()=>{
 const target=seat.value;if(!target)return;
 if(!confirm('「'+seat.selectedOptions[0].text+'」을 휴지통으로 옮길까요? 작성 기록과 제출본은 보존되며 휴지통에서 복원할 수 있습니다.'))return;
 try{await tick();if(queue.size||working)throw Error('원고 저장이 끝난 뒤 다시 시도하세요.');await api('course',{action:'trashMove',id:target});await tick();await showTrash()}catch(e){alert(e.message)}
});
workspaceButton('휴지통',()=>showTrash().catch(e=>alert(e.message)));
const trashDialog=document.createElement('dialog');trashDialog.id='trashDialog';trashDialog.innerHTML='<h2>원고 휴지통</h2><p>원고와 작성 기록은 보존됩니다. 제출본과 첨삭 기록은 과제에서 계속 확인할 수 있습니다.</p><div id="trashList"></div><p id="trashStatus" role="status"></p><button type="button" id="closeTrash">닫기</button>';document.body.append(trashDialog);$('closeTrash').onclick=()=>trashDialog.close();
async function showTrash(){
 const result=await api('course',{action:'trashList'}),list=$('trashList');list.replaceChildren();$('trashStatus').textContent='';
 if(!result.papers.length)list.textContent='휴지통이 비어 있습니다.';
 for(const paper of result.papers){const row=document.createElement('p');row.textContent=paper.name+' · '+new Date(paper.deleted).toLocaleDateString('ko-KR')+' ';const b=document.createElement('button');b.textContent='복원';b.onclick=async()=>{b.disabled=true;try{await api('course',{action:'trashRestore',id:paper.id});await tick();await showTrash();$('trashStatus').textContent='원고를 복원했습니다.'}catch(e){$('trashStatus').textContent=e.message}finally{b.disabled=false}};row.append(b);list.append(row)}
 if(!trashDialog.open)trashDialog.showModal();
}
if(demoMode){workspaceButton('체험 자료 새로 만들기',()=>{if(confirm('체험 중 작성한 내용과 설정을 지우고 최신 예시 자료를 만들까요? 실제 강의실에는 영향을 주지 않습니다.')){sessionStorage.removeItem('munjang-example-v3');location.reload();}});}
// END WORKSPACE TOOLS
