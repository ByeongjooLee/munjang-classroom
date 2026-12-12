// BEGIN CLEAN INTERFACE
function uiDetails(label,className='uiMenu'){const d=document.createElement('details'),s=document.createElement('summary'),panel=document.createElement('div');d.className=className;s.textContent=label;panel.className='uiMenuPanel';d.append(s,panel);return {root:d,panel};}
const appHeader=document.querySelector('header'),appNav=document.querySelector('nav'),paperArticle=body.closest('article');
appHeader.classList.add('appHeader');appNav.classList.add('paperBar');
const headerActions=document.createElement('div');headerActions.className='headerActions';appHeader.append(headerActions);headerActions.append($('courseTab'),$('peerTab'));
const classroomMenu=uiDetails('강의실 메뉴');headerActions.append(classroomMenu.root);classroomMenu.panel.append($('accounts'),$('bankTab'),$('quizTab'),$('demoSwitch'),$('role'));headerActions.append($('net'));
const paperActions=uiDetails('원고 도구');appNav.append(paperActions.root);paperActions.panel.append(writingTools);
const exportMenu=uiDetails('내려받기');appNav.append(exportMenu.root);exportMenu.panel.append($('fileFormat').closest('label'),$('downloadPaper'),$('exportMsg'));$('downloadPaper').textContent='파일 내려받기';
const editorToolbar=document.createElement('div');editorToolbar.className='editorToolbar';editorToolbar.setAttribute('aria-label','글쓰기 도구');paperArticle.querySelector('.paperInput').before(editorToolbar);editorToolbar.append($('tools'));
const formatMenu=uiDetails('서식');$('tools').append(formatMenu.root);formatMenu.panel.append($('fontSize').closest('label'),$('align'),$('indent'),$('outdent'));
$('para').textContent='문단';$('quote').textContent='인용';$('foot').textContent='각주';
const titleDetails=uiDetails('제목·저자·목차','paperDetails');detailsPanel.before(titleDetails.root);titleDetails.panel.append(detailsPanel);
paperArticle.querySelector('h1').id='paperHeading';paperArticle.querySelector('h1+p').classList.add('paperIntro');paperArticle.querySelector('h1+p').textContent='생각을 문장으로, 문장을 나의 글로.';
const simpleSyncDetails=syncManuscriptDetails;syncManuscriptDetails=()=>{simpleSyncDetails();document.body.classList.toggle('teacher-ui',teacher);document.body.classList.toggle('student-ui',!teacher);$('paperHeading').textContent=manuscriptDetails(get('layout')).title||'제목 없는 글';};
$('manuscriptTitle').addEventListener('input',()=>{$('paperHeading').textContent=$('manuscriptTitle').value||'제목 없는 글';});
const feedbackToggle=document.createElement('button');feedbackToggle.type='button';feedbackToggle.id='feedbackView';feedbackToggle.textContent='첨삭본 보기';feedbackToggle.setAttribute('aria-pressed','false');appNav.append(feedbackToggle);feedbackToggle.onclick=()=>{const on=document.body.classList.toggle('showFeedback');feedbackToggle.setAttribute('aria-pressed',String(on));feedbackToggle.textContent=on?'첨삭본 닫기':'첨삭본 보기';requestAnimationFrame(paint);};
const feedbackSummary=document.createElement('div');feedbackSummary.className='feedbackSummary';const feedbackAside=$('review').parentElement;feedbackAside.prepend(feedbackSummary);feedbackSummary.append($('guide'),[...feedbackAside.children].find(el=>el.tagName==='H2'),$('memoTools'),$('comments'));
const replayDetails=uiDetails('작성 과정 살펴보기','replayDetails');const replayStart=$('review').querySelector('hr');if(replayStart){const nodes=[];for(let n=replayStart.nextSibling;n;n=n.nextSibling)nodes.push(n);replayStart.replaceWith(replayDetails.root);replayDetails.panel.append(...nodes);}
const logDetails=uiDetails('전체 작성 기록','logDetails');logDetails.panel.append(...[...$('writingLog').children].filter(el=>el.tagName!=='H2'));$('writingLog').replaceChildren(logDetails.root);
const guideDetails=uiDetails('글쓰기 도움말','guideDetails');guideDetails.panel.append(...[...$('guide').children].filter(el=>el.tagName!=='H2'));$('guide').replaceChildren(guideDetails.root);
const extraMarks=uiDetails('첨삭 수정');$('undoMark').after(extraMarks.root);extraMarks.panel.append($('removeMark'),$('undoMark'));
const tip=uiDetails('색상 안내','colorDetails');$('pasteHint').before(tip.root);tip.panel.append($('pasteHint'));
for(const menu of document.querySelectorAll('.uiMenu')){menu.addEventListener('toggle',()=>{if(menu.open)for(const other of document.querySelectorAll('.uiMenu'))if(other!==menu&&!other.contains(menu))other.open=false;});}
document.addEventListener('pointerdown',e=>{for(const menu of document.querySelectorAll('.uiMenu[open]'))if(!menu.contains(e.target))menu.open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape')for(const menu of document.querySelectorAll('.uiMenu[open]'))menu.open=false;});
// Document tabs use the existing paper switch so draft and feedback guards still run.
{
 const strip=document.createElement('div'), tabs=document.createElement('div');
 strip.className='documentStrip';tabs.className='documentTabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','최근 열어 본 원고');
 appNav.after(strip);strip.append(tabs);
 function action(root,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;root.append(b);return b}
 let recent=[],scope='',active='',signature='';
 function updateTabs(){
  if(!state)return;
  const key=JSON.stringify([state.room,state.id,teacher]);
  if(scope!==key){recent=[];scope=key;active='';signature=''}
  const options=new Map(Array.from(seat.options,o=>[o.value,o.text]));
  recent=recent.filter(id=>options.has(id));
  if(seat.value&&!recent.includes(seat.value))recent.push(seat.value);
  if(recent.length>6)recent.shift();
  const entries=recent.map(id=>[id,options.get(id)]);
  const next=JSON.stringify([entries,seat.value]);
  if(signature===next)return;
  signature=next;
  if(active!==seat.value){active=seat.value;findBox.hidden=true;query.value='';result.textContent=''}
  tabs.replaceChildren();
  for(const [id,title] of entries){
   const tab=action(tabs,title,()=>{
    if(composing||feedbackSending||!Array.from(seat.options).some(o=>o.value===id))return;
    if(id!==seat.value){seat.value=id;seat.dispatchEvent(new Event('change',{bubbles:true}))}
    updateTabs();
   });
   tab.title=title;
   if(id===seat.value){tab.setAttribute('aria-current','page');requestAnimationFrame(()=>{if(tab.isConnected&&tabs.scrollWidth>tabs.clientWidth)tabs.scrollLeft=tab.offsetLeft-tabs.offsetLeft-12})}
  }
 }
 const findButton=action(strip,'본문 찾기',()=>{findBox.hidden=!findBox.hidden;if(!findBox.hidden){query.focus();query.select()}});
 const panel=action(strip,'피드백 닫기',()=>{
  const off=document.body.classList.toggle('panelClosed');
  panel.textContent=off?'피드백 열기':'피드백 닫기';panel.setAttribute('aria-expanded',String(!off));
  requestAnimationFrame(()=>{sizeWritingPaper();paint()});
 });
 panel.setAttribute('aria-expanded','true');panel.setAttribute('aria-controls','feedbackPanel');feedbackAside.id='feedbackPanel';
 const findBox=document.createElement('form'),query=document.createElement('input'),result=document.createElement('span');
 findBox.className='paperSearch';findBox.hidden=true;strip.after(findBox);findBox.setAttribute('role','search');
 query.type='search';query.placeholder='본문에서 찾기';query.setAttribute('aria-label','본문 검색어');result.setAttribute('role','status');findBox.append(query,result);
 let index=-1,last='';
 function findMatch(step){
  const word=query.value,source=body.value;
  if(!word){result.textContent='검색어를 입력하세요';query.focus();return}
  const positions=[];
  for(let i=source.indexOf(word);i>=0;i=source.indexOf(word,i+word.length))positions.push(i);
  if(!positions.length){result.textContent='결과 없음';return}
  if(last!==word){index=-1;last=word}
  index=index<0?(step<0?positions.length-1:0):(index+step+positions.length)%positions.length;
  const at=positions[index];result.textContent=(index+1)+' / '+positions.length;
  body.focus({preventScroll:true});body.setSelectionRange(at,at+word.length);
  const mirror=document.createElement('div'),style=getComputedStyle(body);
  mirror.style.cssText='position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;top:0;left:0;box-sizing:border-box';
  for(const k of ['font','lineHeight','padding','letterSpacing','wordBreak','textIndent','tabSize'])mirror.style[k]=style[k];
  mirror.style.width=body.clientWidth+'px';mirror.textContent=source.slice(0,at);
  const marker=document.createElement('span');marker.textContent=word[0];mirror.append(marker);document.body.append(mirror);
  const y=marker.offsetTop;mirror.remove();body.scrollTop=Math.max(0,y-body.clientHeight/2);
  const screenY=body.getBoundingClientRect().top+y-body.scrollTop;
  if(screenY<100||screenY>innerHeight-60)window.scrollBy(0,screenY-innerHeight/2);
 }
 query.oninput=()=>{index=-1;result.textContent=''};
 findBox.onsubmit=e=>{e.preventDefault();findMatch(1)};
 action(findBox,'이전',()=>findMatch(-1));action(findBox,'다음',()=>findMatch(1));action(findBox,'닫기',()=>{findBox.hidden=true;findButton.focus()});
 query.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();findBox.hidden=true;findButton.focus()}};
 const sync=syncManuscriptDetails;syncManuscriptDetails=()=>{sync();updateTabs()};
 new MutationObserver(updateTabs).observe(seat,{childList:true});
 seat.addEventListener('change',updateTabs);
 const wide=matchMedia('(min-width: 1100px)');
 function arrangeFormat(){
  const target=wide.matches?$('tools'):formatMenu.panel;
  target.append($('fontSize').closest('label'),$('align'),$('indent'),$('outdent'));
  formatMenu.root.hidden=wide.matches;
 }
 wide.addEventListener('change',arrangeFormat);arrangeFormat();
}
// END CLEAN INTERFACE
