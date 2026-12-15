// BEGIN MANUSCRIPT BOARD
function boardSelect(rows,{query='',filter='all',sort='recent'}={}){
 const q=query.trim().normalize('NFC').toLocaleLowerCase();
 return rows.filter(r=>(!q||[r.name,r.title,r.author,r.text].join(' ').normalize('NFC').toLocaleLowerCase().includes(q))&&(filter==='all'||filter==='pinned'&&r.pinned||filter==='source'&&r.source||r.status===filter)).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||(sort==='name'?a.name.localeCompare(b.name,'ko'):sort==='title'?a.title.localeCompare(b.title,'ko'):b.updated-a.updated)||a.id.localeCompare(b.id));
}
const boardHero=document.createElement('section');boardHero.id='boardHero';boardHero.innerHTML='<div class="boardIntro"><span class="boardEyebrow">문장실 · WRITING BOARD</span><h1 id="boardTitle">원고 보드</h1><p id="boardDescription">한 편의 글이 자라는 과정을 한곳에서 살펴보세요.</p></div><div id="boardMetrics" aria-label="원고 현황"></div><div class="boardControls"><label class="boardSearch">원고 찾기<input id="boardSearch" type="search" placeholder="이름, 제목, 본문으로 검색" autocomplete="off"></label><label>모아 보기<select id="boardFilter" aria-label="모아 보기"><option value="all">전체 원고</option><option value="waiting">피드백 없음</option><option value="feedback">피드백 있음</option><option value="empty">작성 전</option><option value="source">출처 확인 필요</option><option value="pinned">내 기기에 고정한 원고</option></select></label><label>정렬<select id="boardSort" aria-label="정렬"><option value="recent">최근 본문 수정순</option><option value="name">작성자 이름순</option><option value="title">제목순</option></select></label><label>보기 방식<select id="boardLayout" aria-label="보기 방식"><option value="grid">카드</option><option value="list">목록</option><option value="sections">피드백별 묶음</option></select></label><button id="boardReset" type="button">검색 초기화</button></div><p id="boardResults" role="status"></p>';$('roster').before(boardHero);
const boardEmpty=document.createElement('p');boardEmpty.id='boardEmpty';boardEmpty.textContent='조건에 맞는 원고가 없습니다. 검색어나 필터를 바꿔 보세요.';$('roster').after(boardEmpty);
const boardButton=document.createElement('button');boardButton.type='button';boardButton.id='openBoard';boardButton.textContent='내 원고 보드';appNav.prepend(boardButton);boardButton.onclick=()=>{overview(true);window.scrollTo(0,0);};
const newPaperDialog=document.createElement('dialog');
newPaperDialog.id='createManuscript';
newPaperDialog.setAttribute('aria-labelledby','newPaperHeading');
newPaperDialog.innerHTML='<form><h2 id="newPaperHeading">새 글쓰기</h2><label>원고 이름<input id="paperNameInput" autofocus required maxlength="80" placeholder="예시  관찰 일기 초고"></label><p role="alert"></p><div><button type="button">취소</button><button type="submit">원고 만들기</button></div></form>';
document.body.append(newPaperDialog);
{
 const form=newPaperDialog.querySelector('form'),input=$('paperNameInput'),error=form.querySelector('p');
 const cancel=form.querySelector('[type=button]'),submit=form.querySelector('[type=submit]');
 $('newPaper').onclick=()=>{if(teacher)return;form.reset();error.textContent='';newPaperDialog.showModal()};
 cancel.onclick=()=>newPaperDialog.close();
 newPaperDialog.oncancel=e=>{if(submit.disabled)e.preventDefault()};
 form.onsubmit=async e=>{
  e.preventDefault();
  if(teacher||submit.disabled)return;
  const title=input.value.trim();
  if(!title){error.textContent='원고 이름을 입력하세요.';input.focus();return}
  cancel.disabled=submit.disabled=true;
  try{
   const result=await api('paper',{title});
   wanted=result.id;newPaperDialog.close();
   await tick();
   if(seat.value===result.id){overview(false);window.scrollTo(0,0);body.focus({preventScroll:true})}
  }catch(e){error.textContent=e.message;$('net').textContent=e.message}
  finally{submit.disabled=cancel.disabled=false}
 };
}
const studentActions=document.createElement('div');
studentActions.className='studentActions';
studentActions.innerHTML='<button type="button" id="startPaper">＋ 새 글쓰기</button><button type="button" id="resumePaper">이어 쓰기 →</button>';
$('boardMetrics').after(studentActions);
$('startPaper').onclick=()=>$('newPaper').click();
$('resumePaper').onclick=()=>{
 const last=latestWritten();
 if(!last)return;
 seat.value=last.id;change();overview(false);window.scrollTo(0,0);
};
function latestWritten(rows=[...seat.options].map(o=>boardRow(o.value))){
 return rows.reduce((best,r)=>r.text.trim()&&(!best||r.updated>best.updated)?r:best,null);
}
const studentTrash=document.createElement('button');
studentTrash.type='button';studentTrash.className='studentTrash';studentTrash.textContent='휴지통';
studentTrash.onclick=()=>showTrash().catch(e=>alert(e.message));
$('boardReset').after(studentTrash);
const pinButton=document.createElement('button');pinButton.type='button';pinButton.id='pinPaper';pinButton.textContent='☆ 이 원고 고정';paperActions.panel.prepend(pinButton);
let boardScope='',boardPins=new Set(),boardFrame=0,boardSignature='';
function boardStorageKey(){return 'munjang-board:'+JSON.stringify([demoMode,teacher,state?.room,state?.id||'teacher']);}
function saveBoardPreferences(){try{localStorage.setItem(boardStorageKey(),JSON.stringify({pins:[...boardPins],sort:$('boardSort').value,layout:$('boardLayout').value}));}catch{}}
function updateBoardScope(){if(!state)return;const scope=boardStorageKey();if(scope!==boardScope){boardScope=scope;boardPins=new Set();$('boardSearch').value='';$('boardFilter').value='all';$('boardSort').value='recent';$('boardLayout').value='grid';try{const p=JSON.parse(localStorage.getItem(scope)||'{}');boardPins=new Set(Array.isArray(p.pins)?p.pins.filter(v=>typeof v==='string'):[]);if(['recent','name','title'].includes(p.sort))$('boardSort').value=p.sort;if(['grid','list','sections'].includes(p.layout))$('boardLayout').value=p.layout;}catch{}boardSignature='';}
 boardButton.textContent=teacher?'원고 보드':'내 원고 보드';$('all').textContent='원고 보드로 돌아가기';$('boardTitle').textContent=teacher?'학생 원고 보드':'내 원고 보드';$('boardDescription').textContent=teacher?(state.title||'강의실')+' · '+$('identity').textContent:'원고를 선택하거나 새로운 글을 시작하세요.';pinButton.textContent=boardPins.has(seat.value)?'★ 고정 해제 (내 기기)':'☆ 이 원고 고정 (내 기기)';pinButton.disabled=!seat.value;
}
pinButton.onclick=()=>{if(!seat.value)return;boardPins.has(seat.value)?boardPins.delete(seat.value):boardPins.add(seat.value);saveBoardPreferences();updateBoardScope();for(const o of seat.options)queueTile(o.value);scheduleBoard();};
function scheduleBoard(){if(!boardFrame)boardFrame=requestAnimationFrame(()=>{boardFrame=0;arrangeBoard();});}
const boardStatusNames={empty:'작성 전',waiting:'피드백 없음',feedback:'피드백 있음'};
function boardRow(id){const member=state?.members.find(m=>m.id===id),details=manuscriptDetails(get('layout',id)),edits=get('edits',id),snapshot=tileSnapshots.get(id);const text=snapshot?.text||'';const comments=get('comments',id).length,marks=get('correction',id).reduce((n,v)=>n+(v.items?.length||0),0);return {id,name:member?.name.split(' · ')[0]||'',title:details.title||member?.name.split(' · ').slice(1).join(' · ')||'제목 없는 글',author:details.author,text,updated:Number(edits.at(-1)?.time)||0,comments,marks,status:!text.trim()||(edits.length===1&&edits[0].kind==='과제 양식')?'empty':comments+marks?'feedback':'waiting',source:!!$('tile'+id)?.classList.contains('pastePending'),pinned:boardPins.has(id)};}
// Keep filter buttons mounted during background sync so keyboard focus is preserved.
const statusFilters=['all','waiting','feedback','empty'].map(key=>{
 const button=document.createElement('button');
 button.type='button';
 button.dataset.filter=key;
 button.append(key==='all'?'전체':boardStatusNames[key],document.createElement('strong'));
 button.onclick=()=>{
  $('boardFilter').value=key;
  scheduleBoard();
 };
 $('boardMetrics').append(button);
 return button;
});
$('boardMetrics').setAttribute('role','group');
const basicTile=tile;tile=function(id){basicTile(id);const b=$('tile'+id),r=boardRow(id);b.classList.add('boardCard');b.dataset.paper=id;b.dataset.status=r.status;b.firstChild.textContent=r.title;let meta=b.querySelector('.boardCardMeta');if(!meta){meta=document.createElement('small');meta.className='boardCardMeta';b.insertBefore(meta,b.lastChild);}const date=r.updated?new Date(r.updated).toLocaleDateString('ko-KR',{month:'short',day:'numeric'}):'';
 const notes=[get('edits',id)[0]?.kind==='과제 양식'?'양식 과제':'',r.pinned?'★ 고정':'',r.source?'출처 확인':'',r.comments?'의견 '+r.comments:'',r.marks?'첨삭 '+r.marks:'',date,r.text.length+'자'];
 if(teacher){
  b.dataset.writer=r.name;
  if(r.author&&r.author!==r.name)notes.unshift('저자 '+r.author);
 }else delete b.dataset.writer;
 meta.dataset.status=boardStatusNames[r.status];
 meta.textContent=notes.filter(Boolean).join(' · ');
 b.dataset.caption=!teacher&&r.status==='waiting'?'작성 중':boardStatusNames[r.status];
 b.title=(teacher?r.name+' · ':'')+r.title+' · '+b.dataset.caption;
 b.setAttribute('aria-label',r.title+' · '+r.name+' · '+boardStatusNames[r.status]);scheduleBoard();};
function arrangeBoard(){if(!state)return;updateBoardScope();const root=$('roster'),all=[...seat.options].map(o=>boardRow(o.value)),rows=boardSelect(all,{query:$('boardSearch').value,filter:$('boardFilter').value,sort:$('boardSort').value}),visible=new Set(rows.map(r=>r.id));
 const counts=Object.fromEntries(Object.keys(boardStatusNames).map(k=>[k,all.filter(r=>r.status===k).length]));if(teacher){
  for(const button of statusFilters){
   const key=button.dataset.filter;
   button.lastChild.textContent=pendingTiles.size&&key!=='all'?'…':key==='all'?all.length:counts[key];
   button.setAttribute('aria-pressed',String($('boardFilter').value===key));
  }
  boardEmpty.textContent=all.length?'조건에 맞는 원고가 없습니다. 검색어나 필터를 바꿔 보세요.':'학생이 입장하면 이곳에 원고가 표시됩니다.';
 }
 const building=pendingTiles.size>0;
 if(!teacher){
  const last=building?null:latestWritten(all);
  $('resumePaper').hidden=!last;
  $('resumePaper').title=last?'최근 수정한 원고 · '+last.title:'';
  $('boardDescription').textContent=last?'최근 수정한 원고　'+last.title:'원고를 선택하거나 새로운 글을 시작하세요.';
  boardEmpty.textContent=all.length?'조건에 맞는 원고가 없습니다. 검색어나 필터를 바꿔 보세요.':'새 글쓰기로 첫 원고를 만들거나 휴지통에서 복원하세요.';
 }
 const layout=$('boardLayout').value;root.dataset.layout=layout;$('boardResults').textContent=(building?'원고 불러오는 중 · ':'')+all.length+'편 중 '+rows.length+'편';boardEmpty.hidden=rows.length>0||building||!document.body.classList.contains('overview');
 const allButtons=[...root.querySelectorAll('button[id^="tile"]')];for(const b of allButtons)b.hidden=!visible.has(b.id.slice(4));
 const signature=layout+'|'+rows.map(r=>r.id+':'+r.status).join('|')+'|'+allButtons.length;if(signature===boardSignature)return;boardSignature=signature;
 const stash=document.createElement('div');stash.hidden=true;stash.className='boardStash';for(const b of allButtons)stash.append(b);
 const fragment=document.createDocumentFragment();fragment.append(stash);
 if(layout==='sections'){for(const key of ['waiting','feedback','empty']){const section=document.createElement('section');section.className='boardColumn';const h=document.createElement('h2'),items=rows.filter(r=>r.status===key);h.textContent=boardStatusNames[key]+' · '+items.length;section.append(h);for(const r of items){const b=[...stash.children].find(b=>b.id==='tile'+r.id);if(b)section.append(b);}if(!items.length){const p=document.createElement('p');p.className='columnEmpty';p.textContent='아직 해당 원고가 없습니다.';section.append(p);}fragment.append(section);}}
 else for(const r of rows){const b=[...stash.children].find(b=>b.id==='tile'+r.id);if(b)fragment.append(b);}
 root.replaceChildren(fragment);
}
for(const id of ['boardSearch','boardFilter','boardSort','boardLayout'])$(id).addEventListener(id==='boardSearch'?'input':'change',()=>{if(id==='boardSort'||id==='boardLayout')saveBoardPreferences();scheduleBoard();});
$('boardReset').onclick=()=>{$('boardSearch').value='';$('boardFilter').value='all';scheduleBoard();};
const basicOverview=overview;overview=function(on){basicOverview(on);$('roster').hidden=!on;if(on)roster();boardEmpty.hidden=true;scheduleBoard();};
const boardSync=syncManuscriptDetails;syncManuscriptDetails=function(){boardSync();updateBoardScope();scheduleBoard();};
// END MANUSCRIPT BOARD
