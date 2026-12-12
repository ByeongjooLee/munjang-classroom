// BEGIN CLEAN INTERFACE
function uiDetails(label,className='uiMenu'){const d=document.createElement('details'),s=document.createElement('summary'),panel=document.createElement('div');d.className=className;s.textContent=label;panel.className='uiMenuPanel';d.append(s,panel);return {root:d,panel};}
const appHeader=document.querySelector('header'),appNav=document.querySelector('nav'),paperArticle=body.closest('article');
appHeader.classList.add('appHeader');appNav.classList.add('paperBar');
const headerActions=document.createElement('div');headerActions.className='headerActions';appHeader.append(headerActions);headerActions.append($('courseTab'),$('peerTab'));
const classroomMenu=uiDetails('강의실 메뉴');headerActions.append(classroomMenu.root);classroomMenu.panel.append($('accounts'),$('bankTab'),$('quizTab'),$('demoSwitch'),$('role'));headerActions.append($('net'));
const paperActions=uiDetails('원고 도구');appNav.append(paperActions.root);paperActions.panel.append(writingTools);
const exportMenu=uiDetails('내려받기');appNav.append(exportMenu.root);exportMenu.panel.append($('fileFormat').closest('label'),$('downloadPaper'),$('exportMsg'));$('downloadPaper').textContent='파일 내려받기';
const editorToolbar=document.createElement('div');editorToolbar.className='editorToolbar';editorToolbar.setAttribute('aria-label','글쓰기 도구');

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
  selectPassage(at,word);
 }
 function selectPassage(at,word){
  const source=body.value;
  body.focus({preventScroll:true});body.setSelectionRange(at,at+word.length);
  const mirror=document.createElement('div'),style=getComputedStyle(body);
  mirror.style.cssText='position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;top:0;left:0;box-sizing:border-box';
  for(const k of ['font','lineHeight','padding','letterSpacing','wordBreak','textIndent','tabSize'])mirror.style[k]=style[k];
  mirror.style.width=body.clientWidth+'px';mirror.textContent=source.slice(0,at);
  const marker=document.createElement('span');marker.textContent=word[0];mirror.append(marker);document.body.append(mirror);
  const y=marker.offsetTop;mirror.remove();body.scrollTop=Math.max(0,y-body.clientHeight/2);
  const screenY=body.getBoundingClientRect().top+y-body.scrollTop;
  if(screenY<ribbon.offsetHeight+12||screenY>innerHeight-60){
   const delta=screenY-(innerHeight+ribbon.offsetHeight)/2;
   if(document.body.classList.contains('focusWriting'))paperArticle.scrollTop+=delta;else window.scrollBy(0,delta);
  }
 }
 query.oninput=()=>{index=-1;result.textContent=''};
 findBox.onsubmit=e=>{e.preventDefault();findMatch(1)};
 action(findBox,'이전',()=>findMatch(-1));action(findBox,'다음',()=>findMatch(1));action(findBox,'닫기',()=>{findBox.hidden=true;findButton.focus()});
 query.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();findBox.hidden=true;findButton.focus()}};
 const sync=syncManuscriptDetails;syncManuscriptDetails=()=>{sync();updateTabs()};
 new MutationObserver(updateTabs).observe(seat,{childList:true});
 seat.addEventListener('change',updateTabs);
 const ribbon=document.createElement('div'), row=document.createElement('div');
 ribbon.className='officeRibbon';row.className='officeMenus';row.setAttribute('role','tablist');row.setAttribute('aria-label','원고 편집 메뉴');
 strip.after(ribbon);ribbon.append(row,editorToolbar,findBox);
 const menus=[],groups=[];
 function activate(i,focus=false){
  menus.forEach((button,j)=>{
   button.setAttribute('aria-selected',String(i===j));button.tabIndex=i===j?0:-1;
   groups[j].hidden=i!==j;
  });
  if(i!==1)findBox.hidden=true;
  if(focus)menus[i].focus();
 }
 for(const [i,name] of ['파일','편집','보기','입력','서식','퇴고'].entries()){
  const button=action(row,name,()=>activate(i)),group=document.createElement('div');
  button.id='officeTab'+i;group.id='officeGroup'+i;group.className='officeGroup';
  button.setAttribute('role','tab');button.setAttribute('aria-controls',group.id);
  group.setAttribute('role','tabpanel');group.setAttribute('aria-labelledby',button.id);
  button.onkeydown=e=>{
   const next={ArrowRight:(i+1)%menus.length,ArrowLeft:(i+menus.length-1)%menus.length,Home:0,End:menus.length-1}[e.key];
   if(next!==undefined){e.preventDefault();activate(next,true)}
  };
  menus.push(button);groups.push(group);editorToolbar.append(group);
 }
 const [file,edit,view,input,format,proof]=groups;
 const proofDialog=courseEl('dialog',undefined,document.body);
 proofDialog.id='proofDialog';proofDialog.setAttribute('aria-labelledby','proofTitle');
 const proofStatus=courseEl('small','',proof);proofStatus.setAttribute('role','status');
 function proofKey(){return 'munjang-proof:'+JSON.stringify([demoMode,state.room,state.id,teacher,seat.value])}
 const memory=new Map();
 function proofData(){
  const k=proofKey();
  if(!memory.has(k)){
   let data={};
   try{data=JSON.parse(sessionStorage.getItem(k))||{}}catch{}
   memory.set(k,data);
  }
  return memory.get(k);
 }
 function remember(data){
  memory.set(proofKey(),data);
  try{sessionStorage.setItem(proofKey(),JSON.stringify(data))}
  catch{proofStatus.textContent='현재 화면에서만 유지됩니다.'}
 }
 function baseline(){
  const base=proofData().base,events=get('edits');
  return base&&base.count<=events.length&&events[base.count-1]?.time===base.time?base.count:0;
 }
 function proofLabel(){
  if(!seat.value){proofStatus.textContent='원고를 선택하세요.';return}
  const count=baseline();
  proofStatus.textContent=count?'기준 · '+count+'단계 (이 탭)':'비교 기준을 먼저 표시해 두세요.';
 }
 function openProof(){
  if(!seat.value||composing)return;
  stopReplay();
  const key=proofKey(),text=body.value,items=proofIssues(text,notes),data=proofData();
  proofDialog.replaceChildren();
  const head=courseEl('div',undefined,proofDialog);head.className='proofHead';
  courseEl('h2','퇴고 점검',head).id='proofTitle';action(head,'닫기',()=>proofDialog.close());
  courseEl('p','현재 본문에서 다시 읽을 곳을 찾습니다. 긴 문장(80자 이상), 바로 반복한 낱말, 연속 공백, 내용 없는 각주를 표시합니다. 의도한 표현은 그대로 두세요.',proofDialog);
  const checks=['글의 중심 생각이 첫 문단과 결말에 드러나는가?','문단의 순서와 연결이 자연스러운가?','주장에 근거가 있고 인용한 곳에 출처를 밝혔는가?','소리 내어 읽고 어색한 표현과 군더더기를 다듬었는가?'];
  const progress=courseEl('h3','',proofDialog);progress.setAttribute('role','status');
  const update=()=>progress.textContent='스스로 확인 · '+checks.filter((_,i)=>data.checks?.[i]).length+' / '+checks.length;
  update();
  const boxes=checks.map((label,i)=>{
   const line=courseEl('label',undefined,proofDialog),box=courseEl('input',undefined,line);box.type='checkbox';box.checked=!!data.checks?.[i];line.append(document.createTextNode(label));
   box.onchange=()=>{if(key!==proofKey())return;(data.checks??=[])[i]=box.checked;remember(data);update()};return box;
  });
  action(proofDialog,'체크 초기화',()=>{if(key!==proofKey())return;data.checks=[];boxes.forEach(b=>b.checked=false);remember(data);update()});
  courseEl('small',' 이 탭에서 원고별로 유지됩니다.',proofDialog);
  const heading=courseEl('h3','다시 읽을 곳 · '+items.length,proofDialog);
  if(!items.length)courseEl('p','네 가지 점검 항목에 해당하는 부분이 없습니다.',proofDialog);
  const list=courseEl('div',undefined,proofDialog);let offset=0;
  const more=action(proofDialog,'더 보기',renderMore);
  function renderMore(){
   for(const item of items.slice(offset,offset+30)){
    const button=action(list,'',()=>{
     if(key!==proofKey()||text!==body.value){heading.textContent='원고가 바뀌었습니다. 점검을 다시 열어 주세요.';return}
     proofDialog.close();selectPassage(item.start,item.quote);
    });
    courseEl('strong',item.label,button);
    const start=Math.max(0,item.start-16),end=Math.min(text.length,item.start+item.quote.length+16);
    const snippet=courseEl('span',undefined,button);snippet.append(document.createTextNode(text.slice(start,item.start)));
    courseEl('mark',item.quote.trim()?item.quote:'␣␣',snippet);snippet.append(document.createTextNode(text.slice(item.start+item.quote.length,end)));
   }
   offset+=30;more.hidden=offset>=items.length;
  }
  renderMore();proofDialog.showModal();proofDialog.scrollTop=0;
 }
 action(proof,'퇴고 점검',openProof);
 action(proof,'현재 글을 기준으로',()=>{
  if(!seat.value||composing)return;
  const events=get('edits'),count=pos??events.length;
  if(!count||!body.value.trim()){proofStatus.textContent='본문을 작성한 뒤 기준을 표시하세요.';return}
  const data=proofData();data.base={count,time:events[count-1].time};remember(data);proofLabel();
 });
 action(proof,'수정 전후 비교',()=>{
  if(!seat.value)return;
  const count=baseline();openRevisionComparison();
  if(count){$('revisionFrom').value=String(count);drawRevisionComparison()}
 });
 proof.append(proofStatus);
 const daily=writingTools.firstElementChild;
 view.append(panel,feedbackToggle,bigButton,a4Button,daily);
 edit.append(findButton);
 action(edit,'본문 전체 선택',()=>{body.focus();body.select()});
 action(edit,'처음으로',()=>{body.focus();body.setSelectionRange(0,0);body.scrollTop=0;body.scrollIntoView({block:'start'})});
 action(edit,'끝으로',()=>{body.focus();body.setSelectionRange(body.value.length,body.value.length);body.scrollTop=body.scrollHeight;body.scrollIntoView({block:'end'})});
 input.append($('tools'));
 action(input,'제목·저자·목차',()=>{titleDetails.root.open=true;titleDetails.root.scrollIntoView({block:'center'});$('manuscriptTitle').focus({preventScroll:true})});
 const feedbackEntry=action(input,'교수자 의견 작성',()=>{
  if(document.body.classList.contains('focusWriting'))toggleBigWriting();
  if(document.body.classList.contains('panelClosed'))panel.click();
  $('msg').focus();$('msg').scrollIntoView({block:'center'});
 });
 const studentFormat=document.createElement('div'),teacherFormat=document.createElement('span');
 studentFormat.className='formatControls';format.append(studentFormat,teacherFormat);
 studentFormat.append($('fontSize').closest('label'),$('align'),$('indent'),$('outdent'));
 const newDoc=action(file,'새 글쓰기',()=>$('newPaper').click());
 action(file,'원고 보드',()=>{if(document.body.classList.contains('focusWriting'))toggleBigWriting();$('openBoard').click()});
 const fileTools=document.createElement('div');fileTools.className='fileTools';file.append(fileTools);
 const exitFocus=action(ribbon,'큰 창 닫기',toggleBigWriting);exitFocus.className='exitFocus';
 function arrangeFile(){
  const board=document.body.classList.contains('overview');
  for(const menu of [paperActions,exportMenu]){
   const target=board?menu.root:fileTools;
   if(menu.panel.parentElement!==target){menu.root.open=false;target.append(menu.panel)}
   menu.root.hidden=!board;
  }
 }
 new MutationObserver(arrangeFile).observe(document.body,{attributes:true,attributeFilter:['class']});arrangeFile();
 let roleMode;
 const syncRibbon=syncManuscriptDetails;
 syncManuscriptDetails=()=>{
  syncRibbon();proofLabel();
  if(roleMode!==teacher){roleMode=teacher;activate(teacher?2:3)}
  newDoc.hidden=studentFormat.hidden=teacher;teacherFormat.hidden=feedbackEntry.hidden=!teacher;
  const layout=get('layout');
  teacherFormat.textContent='학생 원고 서식 · '+(layout[1]||18)+' px · '+({left:'왼쪽',right:'오른쪽',center:'가운데'}[layout[0]]||'왼쪽')+' 정렬 (읽기 전용)';
 };
 activate(3);
 new ResizeObserver(()=>{if(ribbon.offsetHeight)document.documentElement.style.setProperty('--ribbon-height',ribbon.offsetHeight+'px')}).observe(ribbon);
}
// END CLEAN INTERFACE
