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
// END CLEAN INTERFACE
