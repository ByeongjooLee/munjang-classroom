let courseGeneration=0;
const courseKind=k=>k==='draft'?'초고':'수정본';
const courseTime=t=>t?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' (한국 시각)':'마감 없음';
function courseEl(tag,text,parent){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(parent)parent.append(el);return el;}
function courseButton(parent,label,action){const b=courseEl('button',label,parent);b.type='button';b.onclick=async()=>{b.disabled=true;$('courseStatus').textContent='';try{await action()}catch(e){$('courseStatus').textContent=e.message}finally{b.disabled=false}};return b;}
async function flushCourse(){
 const until=Date.now()+15000;
 while(working&&Date.now()<until)await new Promise(r=>setTimeout(r,40));
 if(working||locked)throw Error('원고 저장 상태를 확인한 뒤 다시 시도하세요.');
 await tick();
 if(queue.size||locked)throw Error('저장되지 않은 변경이 있습니다. 연결 상태를 확인하세요.');
}
async function showCourse(){
 stopReplay();if(!state)return;
 if(!$('courseDialog').open)$('courseDialog').showModal();
 const generation=++courseGeneration;
 $('courseStatus').textContent='불러오는 중';
 try{const data=await api('course',{action:'list'});if(generation!==courseGeneration)return;
  const root=$('courseContent');root.replaceChildren();$('courseStatus').textContent='';
  if(teacher)courseCreateForm(root);
  if(!data.assignments.length)courseEl('p','아직 배포된 과제가 없습니다.',root);
  for(const a of data.assignments)renderCourseAssignment(a,data,root);
 }catch(e){if(generation===courseGeneration)$('courseStatus').textContent=e.message}
}
function courseCreateForm(root){
 const details=courseEl('details',undefined,root);courseEl('summary','새 과제 배포',details);
 const form=courseEl('form',undefined,details);
 function input(label,type,required=false){const l=courseEl('label',label,form),i=courseEl(type==='textarea'?'textarea':'input',undefined,l);if(type!=='textarea')i.type=type;i.required=required;return i;}
 const title=input('과제 제목','text',true);title.maxLength=120;
 const prompt=input('주제·작성 안내','textarea',true);prompt.maxLength=8000;
 const min=input('권장 최소 글자 수 (공백 포함, 0은 제한 없음)','number');min.min=0;min.max=1000000;min.value='0';
 const max=input('권장 최대 글자 수 (0은 제한 없음)','number');max.min=0;max.max=1000000;max.value='0';
 const due=input('마감 일시 (한국 시각, 비워 두면 마감 없음)','datetime-local');
 courseEl('p','분량은 안내 기준입니다. 마감 뒤 제출도 받으며 지각으로 표시합니다.',form);
 const submit=courseEl('button','과제 배포',form);submit.type='submit';
 const template=templateUpload(form,title,prompt,submit);
 form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{
  const plain=template.value.trim();
  if((plain||template.dataset.uploaded==='true')&&!validSheet(template.sheet,plain))throw Error('양식에 답변 칸을 1~150개 지정하고 20,000자 이내인지 확인하세요.');
  await api('course',{action:'create',title:title.value,template:plain,sheet:plain?template.sheet:null,prompt:prompt.value,minChars:Number(min.value),maxChars:Number(max.value),due:due.value?new Date(due.value+':00+09:00').getTime():null});
  await showCourse();$('courseStatus').textContent='과제를 배포했습니다.';
 }catch(error){$('courseStatus').textContent=error.message}finally{submit.disabled=false}};
}
function renderCourseAssignment(a,data,root){
 const card=courseEl('section',undefined,root);courseEl('h3',a.title,card);
 courseEl('p',a.prompt,card).className='courseText';
 if(a.template){
  const preview=courseEl('details',undefined,card);
  courseEl('summary','과제 양식 미리보기',preview);
  if(a.sheetData)renderSheet(courseEl('div',undefined,preview),JSON.parse(a.sheetData));
  else courseEl('pre',a.template,preview).className='templatePreview';
  courseEl('p','개인 원고에 양식이 제공됩니다. 교수자는 저장된 입력·수정 과정을 확인할 수 있습니다.',card);
 }
 const rubric=data.rubrics?.find(r=>r.assignment===a.id)||{criteria:defaultCourseRubric,rev:0,locked:false};
 renderRubricTable(rubric.criteria,card);
 if(teacher)renderRubricEditor(a,rubric,card);
 courseEl('p','마감: '+courseTime(a.due)+' · 권장 분량: '+(a.min_chars||0)+'자 이상'+(a.max_chars?' ~ '+a.max_chars+'자 이하':'')+' (공백 포함)',card);
 const subs=data.submissions.filter(v=>v.assignment===a.id),links=data.links.filter(v=>v.assignment===a.id);
 if(teacher){
  const submitted=new Set(subs.map(v=>v.owner));
  const reviewed=data.members.filter(m=>subs.filter(v=>v.owner===m.id).at(-1)?.reviewed).length;
  courseEl('p','대상 '+data.members.length+'명 · 제출 '+submitted.size+'명 · 최신 제출본 검토 완료 '+reviewed+'명',card);
  const wrap=courseEl('div',undefined,card);wrap.className='courseTable';const table=courseEl('table',undefined,wrap),head=courseEl('tr',undefined,courseEl('thead',undefined,table));
  for(const t of ['학생','진행 상태','최근 제출','확인'])courseEl('th',t,head);
  const tbody=courseEl('tbody',undefined,table);
  for(const m of data.members){
   const link=links.find(v=>v.owner===m.id),versions=subs.filter(v=>v.owner===m.id),last=versions.at(-1),row=courseEl('tr',undefined,tbody);
   courseEl('td',m.name,row);courseEl('td',last?(last.reviewed?'검토 완료 · ':'')+courseKind(last.kind)+' 제출'+(last.late?' · 지각':''):link?'작성 중':'미시작',row);
   courseEl('td',last?courseTime(last.created):'—',row);const actions=courseEl('td',undefined,row);
   if(link){
    courseButton(actions,a.template?'입력 과정 보기':'작성 중 원고',()=>openCoursePaper(link.paper));
    if(a.template){
     const events=get('edits',link.paper);
     courseEl('small',events.length?'편집 '+(events.length-1)+'단계':'원고 열어 확인',actions);
    }
   }
   if(last){courseButton(actions,'제출본·비교',()=>showSubmissionVersions(a,m.name,versions));if(!last.reviewed)courseButton(actions,'검토 완료',async()=>{await api('course',{action:'review',id:last.id});await showCourse()});}
  }
 }else{
  const link=links.find(v=>v.owner===state.id),versions=subs.filter(v=>v.owner===state.id),last=versions.at(-1);
  courseEl('p',last?'최근: '+courseKind(last.kind)+' 제출 · '+courseTime(last.created)+(last.late?' · 지각':'')+(last.reviewed?' · 검토 완료':' · 검토 대기'):link?'작성 중':'아직 시작하지 않았습니다.',card);
  if(!link){
   courseButton(card,a.template?'양식으로 시작':'새 원고로 시작',async()=>{await flushCourse();const result=await api('course',{action:'start',assignment:a.id});await openCoursePaper(result.paper)});
   if(!a.template){
   const label=courseEl('label','기존 원고 연결 ',card),select=courseEl('select',undefined,label);
   select.append(new Option('연결할 원고 선택',''));
   for(const m of state.members.filter(m=>!data.links.some(l=>l.paper===m.id)))select.append(new Option(m.name,m.id));
   courseButton(card,'선택한 원고 연결',async()=>{if(!select.value)throw Error('원고를 선택하세요.');await flushCourse();const result=await api('course',{action:'start',assignment:a.id,targetPaper:select.value});await openCoursePaper(result.paper)});
   }
  }else{
   courseButton(card,'원고 이어쓰기',()=>openCoursePaper(link.paper));
   let pending=null;
   async function submit(kind){
    await flushCourse();const revision=cache.get(key('edits',link.paper))?.rev||0;
    if(!pending||pending.kind!==kind||pending.revision!==revision)pending={kind,revision,requestId:crypto.randomUUID()};
    await api('course',{action:'submit',assignment:a.id,...pending});pending=null;await showCourse();$('courseStatus').textContent='제출 당시 원고를 별도로 보존했습니다. 계속 고쳐 쓸 수 있습니다.';
   }
   courseButton(card,versions.some(v=>v.kind==='draft')?'초고 다시 제출':'초고 제출',()=>submit('draft'));
   if(versions.some(v=>v.kind==='draft'))courseButton(card,'수정본 제출',()=>submit('revision'));
   courseEl('p','제출할 때마다 새 제출본이 보존됩니다. 이전 제출본은 덮어쓰지 않습니다.',card);
  }
  if(versions.length)courseButton(card,'내 제출본·비교',()=>showSubmissionVersions(a,'내 원고',versions));
 }
 renderCoursePeers(a,data,card);
}
function renderCoursePeers(a,data,card){
 const peer=data.peer||{rounds:[],tasks:[],received:[]},round=peer.rounds.find(r=>r.assignment===a.id),tasks=peer.tasks.filter(t=>t.assignment===a.id);
 courseEl('h4','과제 동료 첨삭',card);
 if(teacher&&!round){
  courseEl('p','현재 등록 학생에게 다른 학생의 최신 제출본을 최대 2편씩 배정합니다. 배정 뒤에는 대상과 제출본을 고정하며, 나중에 등록·제출한 학생은 이번 배정에 추가되지 않습니다.',card);
  courseButton(card,'동료 첨삭 2편 자동 배정',async()=>{await api('course',{action:'peerAssign',assignment:a.id});await showCourse();$('courseStatus').textContent='동료 첨삭을 배정했습니다. 제출자가 2명이면 본인을 제외해 1편만 배정될 수 있습니다.';});
 }
 if(!round){if(!teacher)courseEl('p','교수자가 동료 첨삭을 배정하면 여기에 표시됩니다.',card);return;}
 courseEl('p','배정: '+courseTime(round.created)+' · 배정 당시 제출본을 읽습니다. 이후 수정본으로 자동 교체되지 않습니다.',card);
 if(teacher){
  courseEl('p','완료 '+tasks.filter(t=>t.completed).length+' / 배정 '+tasks.length+'건',card);
  for(const m of round.members){const mine=tasks.filter(t=>t.reviewer===m.id),details=courseEl('details',undefined,card);
   courseEl('summary',m.name+' · 완료 '+mine.filter(t=>t.completed).length+'/'+mine.length+'편',details);
   for(const t of mine){const line=courseEl('p',t.ownerName+' · '+courseKind(t.kind)+' · '+(t.completed?'첨삭 완료':'미완료')+' ',details);courseButton(line,'첨삭 내용 확인',()=>openPeerReview(a,t));}
  }
 }else{
  courseEl('p','내 첨삭: 완료 '+tasks.filter(t=>t.completed).length+'/'+tasks.length+'편',card);
  if(!tasks.length)courseEl('p','이번 배정에 포함되지 않았습니다. 교수자에게 확인하세요.',card);
  for(const t of tasks){const line=courseEl('p',t.ownerName+' · '+courseKind(t.kind)+' · '+(t.completed?'첨삭 완료':'미완료')+' ',card);courseButton(line,t.completed?'첨삭 확인·수정':'첨삭하기',()=>openPeerReview(a,t));}
  courseEl('h4','내 원고에 받은 동료 의견',card);
  const incoming=peer.received.filter(t=>t.assignment===a.id);
  if(!incoming.length)courseEl('p','아직 완료된 동료 의견이 없습니다.',card);
  for(const r of incoming){const section=courseEl('div',undefined,card);courseEl('p',r.reviewerName+' · '+courseKind(r.kind)+'에 대한 의견 · '+courseTime(r.completed),section);for(const item of peerItems(r)){if(item.quote)courseEl('blockquote',item.quote,section);courseEl('p',item.feedback,section).className='courseText';}}
 }
}
async function openPeerReview(a,task){
 const result=await api('course',{action:'peerRead',assignment:a.id,submission:task.submission,reviewer:task.reviewer});
 const root=$('submissionContent');root.replaceChildren();$('submissionTitle').textContent=a.title+' · '+task.ownerName+'의 '+courseKind(task.kind);
 courseEl('p','제출: '+courseTime(result.created)+' · 첨삭자: '+task.reviewerName,root);
 renderRubricTable(result.rubric||defaultCourseRubric,root);
 const label=courseEl('label','배정된 제출본 (읽기 전용)',root),body=courseEl('textarea',undefined,label);body.value=[...manuscriptHeading(result.snapshot.layout),'',result.snapshot.text].join('\n');body.readOnly=true;body.rows=12;body.style.width='100%';showMediaCopy(root,result.snapshot);
 const ids=[...new Set([...result.snapshot.text.matchAll(/〔(\d+)〕/g)].map(m=>m[1]))];courseEl('p',ids.map(id=>'〔'+id+'〕 '+(result.snapshot.notes[id]||'출처 미등록')).join('\n'),root).className='courseText';
 renderPeerComments({parent:root,body,text:result.snapshot.text,review:result.review,editable:!teacher,onSave:async items=>{await api('course',{action:'peerSave',assignment:a.id,submission:task.submission,items});await showCourse();}});
 if(!$('submissionDialog').open)$('submissionDialog').showModal();
}
async function openCoursePaper(id){
 await flushCourse();wanted=id;await tick();
 if(!state.members.some(m=>m.id===id))throw Error('원고를 불러오지 못했습니다. 현황을 새로고침하세요.');
 if(![...seat.options].some(o=>o.value===id))throw Error('원고가 휴지통에 있습니다. 먼저 복원하세요.');
 seat.value=id;change();overview(false);$('courseDialog').close();document.querySelector('main').scrollIntoView();
 if(!teacher&&history[0]?.kind==='과제 양식'&&history.length===1)selectAnswer(0);
}
async function showSubmissionVersions(a,name,versions){
 const root=$('submissionContent');root.replaceChildren();$('submissionTitle').textContent=a.title+' · '+name;
 const columns=courseEl('div',undefined,root);columns.className='submissionColumns';
 const selectors=[],bodies=[],notes=[];
 for(const title of ['기준 제출본','비교 제출본']){
  const col=courseEl('section',undefined,columns),label=courseEl('label',title+' ',col),select=courseEl('select',undefined,label);
  select.setAttribute('aria-label',title);
  versions.forEach((v,i)=>select.append(new Option((i+1)+'. '+courseKind(v.kind)+' · '+courseTime(v.created)+(v.late?' · 지각':''),v.id)));
  selectors.push(select);bodies.push(courseEl('pre','',col));notes.push(courseEl('p','',col));notes.at(-1).className='courseText';
 }
 selectors[0].value=versions[0].id;selectors[1].value=versions.at(-1).id;
 const summary=courseEl('p','',root);summary.setAttribute('role','status');let generation=0;
 async function render(){const seq=++generation;summary.textContent='불러오는 중';try{
  const results=await Promise.all(selectors.map(s=>api('course',{action:'snapshot',id:s.value})));
  if(seq!==generation)return;
  const [left,right]=results.map(r=>r.snapshot);
  const difference=renderRevisionRuns(left.text,right.text,bodies[0],bodies[1]);
  for(let i=0;i<2;i++){
   const previous=bodies[i].parentElement.querySelector('details');if(previous)previous.remove();
   if(a.sheetData&&results[i].snapshot.answers)showSheetSnapshot(bodies[i].parentElement,JSON.parse(a.sheetData),results[i].snapshot.answers);
   showMediaCopy(bodies[i].parentElement,results[i].snapshot);const snapshot=results[i].snapshot,ids=[...new Set([...snapshot.text.matchAll(/〔(\d+)〕/g)].map(m=>m[1]))];notes[i].textContent=[...manuscriptHeading(snapshot.layout),'',...ids.map(id=>'〔'+id+'〕 '+(snapshot.notes[id]||'출처 미등록'))].join('\n');
  }
  summary.textContent=difference+' 저장된 제출본은 읽기 전용입니다.';
 }catch(e){if(seq===generation)summary.textContent=e.message}}
 selectors.forEach(s=>s.onchange=render);if(!$('submissionDialog').open)$('submissionDialog').showModal();await render();
}
$('courseTab').onclick=showCourse;$('courseRefresh').onclick=showCourse;
$('courseClose').onclick=()=>{courseGeneration++;$('courseDialog').close()};
$('submissionClose').onclick=()=>$('submissionDialog').close();
function demoCourse(x,d,admin){
 if(['trashList','trashMove','trashRestore'].includes(x.action)){
  if(x.action==='trashList')return {papers:d.members.filter(m=>m.trashed&&(admin||m.owner==='d0')).map(m=>({...m,deleted:m.trashed}))};
  const paper=d.members.find(m=>m.id===x.id&&(admin||m.owner==='d0'));if(!paper)throw Error('이 원고를 관리할 권한이 없습니다.');
  paper.trashed=x.action==='trashMove'?Date.now():0;sessionStorage.setItem('munjang-example-v3',JSON.stringify(d));return {ok:true};
 }
 d.assignments??=[];
 if(!d.assignments.some(a=>a.id==='demo-template'))d.assignments.unshift({
  id:'demo-template',title:'체험 과제 · 주장과 근거',prompt:'답변 칸을 선택하고 자기 생각을 써 보세요.',
  template:'1. 내가 주장하고 싶은 것은 무엇인가요?\n[[답변]]\n\n2. 주장을 뒷받침하는 사례를 들어 보세요.\n[[답변]]\n\n3. 예상되는 반론에 어떻게 답할 수 있을까요?\n[[답변]]',
  min_chars:0,max_chars:0,due:null,created:1
 });
 const demoSheet=d.assignments.find(a=>a.id==='demo-template');
 if(!demoSheet.sheetData&&!d.courseLinks?.some(l=>l.assignment===demoSheet.id)){
  const questions=demoSheet.template.split('\n').filter(t=>t&&t!==answerToken);
  const grid=[{tag:'table',widths:[36,64],children:questions.map(text=>({tag:'tr',children:[
   {tag:'td',style:{backgroundColor:'#e1f2ea',fontWeight:'bold'},children:textSheet(text)},
   {tag:'td',style:{height:'92px'},children:textSheet(answerToken)}
  ]}))}];
  demoSheet.template=sheetText(grid);demoSheet.sheetData=JSON.stringify(grid);
 }
 d.courseLinks??=[];d.submissions??=[];const action=x.action||'list',uid='d0';
 const save=()=>sessionStorage.setItem('munjang-example-v3',JSON.stringify(d));
 d.peerRounds??=[];d.peerReviews??=[];
 d.rubrics??=[];
 if(action==='rubricSet'){
  if(!admin)throw Error('교수자 전용입니다.');
  if(d.peerRounds.some(r=>r.assignment===x.assignment))throw Error('이미 동료 첨삭을 배정한 과제입니다.');
  const old=d.rubrics.find(r=>r.assignment===x.assignment);
  if((old?.rev||0)!==x.rev)throw Error('기준표가 바뀌었습니다. 현황을 새로고침하세요.');
  if(x.criteria.length<1||x.criteria.length>8||x.criteria.some(c=>!c.name.trim()||!c.description.trim())||new Set(x.criteria.map(c=>c.name.trim())).size!==x.criteria.length)throw Error('평가 기준 이름과 설명을 확인하세요.');
  const value={assignment:x.assignment,criteria:x.criteria,rev:x.rev+1};if(old)Object.assign(old,value);else d.rubrics.push(value);save();return {rev:value.rev};
 }
 if(['peerAssign','peerRead','peerSave'].includes(action))return demoCoursePeer(x,d,admin,save);
 if(action==='list'){
  const tasks=d.peerRounds.flatMap(r=>r.plan.tasks.map(t=>({...t,assignment:r.assignment,completed:d.peerReviews.find(v=>v.assignment===r.assignment&&v.reviewer===t.reviewer&&v.submission===t.submission)?.completed||0})));
  const peer={rounds:d.peerRounds.map(r=>({assignment:r.assignment,created:r.created,members:r.plan.members.filter(m=>admin||m.id===uid)})),tasks:tasks.filter(t=>admin||t.reviewer===uid),received:tasks.filter(t=>t.completed&&(admin||t.owner===uid)).map(t=>({...t,...d.peerReviews.find(v=>v.assignment===t.assignment&&v.reviewer===t.reviewer&&v.submission===t.submission)}))};
  const rubrics=d.assignments.map(a=>{const r=d.rubrics.find(r=>r.assignment===a.id),p=d.peerRounds.find(p=>p.assignment===a.id);return {assignment:a.id,criteria:p?(p.plan.rubric||defaultCourseRubric):(r?.criteria||defaultCourseRubric),rev:r?.rev||0,locked:!!p};});
  return {peer,rubrics,assignments:d.assignments,members:d.members.filter(m=>m.id===m.owner&&(admin||m.id===uid)).map(m=>({id:m.id,name:m.name.split(' · ')[0]})),links:d.courseLinks.filter(l=>admin||l.owner===uid),submissions:d.submissions.filter(s=>admin||s.owner===uid).map(({snapshot,...v})=>v)};
 }
 if(action==='create'&&admin){if(x.template?.length>20000)throw Error('양식은 20,000자까지 가능합니다.');d.assignments.unshift({id:crypto.randomUUID(),sheetData:x.sheet?JSON.stringify(x.sheet):null,template:x.template||'',title:x.title,prompt:x.prompt,min_chars:x.minChars,max_chars:x.maxChars,due:x.due,created:Date.now()});save();return {ok:true};}
 if(action==='snapshot'){const row=d.submissions.find(v=>v.id===x.id&&(admin||v.owner===uid));if(!row)throw Error('제출본을 찾을 수 없습니다.');return row;}
 if(action==='review'&&admin){const row=d.submissions.find(v=>v.id===x.id);if(row)row.reviewed=Date.now();save();return {ok:true};}
 if(admin)throw Error('학생 체험에서 제출하세요.');
 const a=d.assignments.find(v=>v.id===x.assignment);if(!a)throw Error('과제를 찾을 수 없습니다.');
 let link=d.courseLinks.find(v=>v.assignment===a.id&&v.owner===uid);
 if(action==='start'){
  if(d.members.find(m=>m.id===(link?.paper||x.targetPaper))?.trashed)throw Error('휴지통에 있는 원고입니다. 복원한 뒤 작성하세요.');
  if(!link&&a.template&&x.targetPaper)throw Error('양식 과제는 새 원고로 시작하세요.');
  if(!link){const paper=x.targetPaper||crypto.randomUUID();
   if(a.template)d.docs.push({id:paper,kind:'edits',rev:1,data:[{at:0,del:0,add:a.template,kind:'과제 양식',time:Date.now(),sheet:a.sheetData?JSON.parse(a.sheetData):undefined}]});
   if(!x.targetPaper)d.members.push({id:paper,owner:uid,name:'예시 생도 가 · '+a.title});link={assignment:a.id,owner:uid,paper};d.courseLinks.push(link);save();}return {paper:link.paper};
 }
 if(action==='submit'&&link){
  if(d.members.find(m=>m.id===link.paper)?.trashed)throw Error('휴지통에 있는 원고입니다. 복원한 뒤 작성하세요.');
  if(d.submissions.some(v=>v.id===x.requestId))return {id:x.requestId};
  const doc=d.docs.find(v=>v.id===link.paper&&v.kind==='edits'),events=doc?.data||[],text=revisionText(events,events.length),notes={};
  if(!text.trim())throw Error('빈 원고는 제출할 수 없습니다.');
  if(a.template&&text.replace(/\s|\[\[답변\]\]/g,'')===a.template.replace(/\s|\[\[답변\]\]/g,''))throw Error('양식에 답변을 입력한 뒤 제출하세요.');
  if(x.kind==='revision'&&!d.submissions.some(v=>v.assignment===a.id&&v.owner===uid&&v.kind==='draft'))throw Error('초고를 먼저 제출하세요.');
  for(const e of events)if(e.note)notes[e.note.id]=e.note.text;
  const now=Date.now();d.submissions.push({id:x.requestId,assignment:a.id,owner:uid,paper:link.paper,kind:x.kind,created:now,late:a.due&&now>a.due?1:0,reviewed:0,snapshot:{text,notes,answers:a.sheetData?sheetAnswers(events,text):undefined,revision:doc.rev,step:events.length,layout:visibleLayout(structuredClone(d.docs.find(v=>v.id===link.paper&&v.kind==='layout')?.data||[]),text)}});save();return {id:x.requestId};
 }
 throw Error('요청을 확인하세요.');
}
function demoCoursePeer(x,d,admin,save){
 let round=d.peerRounds.find(r=>r.assignment===x.assignment);
 if(x.action==='peerAssign'){
  if(!admin)throw Error('교수자 전용입니다.');
  if(!round){const submissions=d.submissions.filter(v=>v.assignment===x.assignment);if(new Set(submissions.map(v=>v.owner)).size<2)throw Error('서로 다른 학생 2명 이상의 제출본이 필요합니다.');
   round={assignment:x.assignment,created:Date.now(),plan:makePeerPlan(d.members.filter(m=>m.id===m.owner).map(m=>({id:m.id,name:m.name.split(' · ')[0]})),submissions)};round.plan.rubric=d.rubrics.find(r=>r.assignment===x.assignment)?.criteria||defaultCourseRubric;d.peerRounds.push(round);save();
  }return {ok:true};
 }
 const reviewer=admin?x.reviewer:'d0',task=round?.plan.tasks.find(t=>t.reviewer===reviewer&&t.submission===x.submission);
 if(!task)throw Error('배정된 첨삭만 열 수 있습니다.');
 const source=d.submissions.find(v=>v.id===task.submission),review=d.peerReviews.find(v=>v.assignment===x.assignment&&v.reviewer===reviewer&&v.submission===x.submission);
 if(x.action==='peerRead')return {...task,rubric:round.plan.rubric||defaultCourseRubric,snapshot:source.snapshot,created:source.created,review:review?{...review,items:peerItems(review)}:null};
 if(admin)throw Error('학생만 첨삭을 작성할 수 있습니다.');
 const {quote,feedback}=packPeerItems(x,source.snapshot.text,review);
 const value={assignment:x.assignment,reviewer,submission:x.submission,quote,feedback,completed:Date.now()};if(review)Object.assign(review,value);else d.peerReviews.push(value);save();return {ok:true};
}
function renderRubricTable(criteria,parent){
 const section=courseEl('section',undefined,parent);courseEl('h4','과제 평가 기준표',section);
 const table=courseEl('table',undefined,section);table.style.width='100%';table.style.borderCollapse='collapse';
 const head=courseEl('tr',undefined,courseEl('thead',undefined,table));for(const text of ['기준','살펴볼 내용']){const th=courseEl('th',text,head);th.scope='col';th.style.textAlign='left';}
 const body=courseEl('tbody',undefined,table);
 for(const c of criteria){const row=courseEl('tr',undefined,body);const name=courseEl('th',c.name,row);name.scope='row';name.style.textAlign='left';name.style.minWidth='5em';const cell=courseEl('td',c.description,row);cell.className='courseText';cell.style.padding='8px';}
 courseEl('p','기준을 참고해 구체적인 구절과 개선할 점을 의견에 적어 주세요.',section);
}
function renderRubricEditor(a,rubric,parent){
 if(rubric.locked){courseEl('p','동료 첨삭 배정 당시의 평가 기준표입니다. 배정 후에는 변경하지 않습니다.',parent);return;}
 const details=courseEl('details',undefined,parent);courseEl('summary','평가 기준표 설정',details);
 const form=courseEl('form',undefined,details),rows=courseEl('div',undefined,form),fields=[];
 function add(c={name:'',description:''}){
  if(fields.length>=8)return;
  const row=courseEl('fieldset',undefined,rows);courseEl('legend','평가 기준',row);
  const nl=courseEl('label','기준 이름',row),name=courseEl('input',undefined,nl);name.value=c.name;name.required=true;name.maxLength=40;
  const dl=courseEl('label','살펴볼 내용',row),description=courseEl('textarea',undefined,dl);description.value=c.description;description.required=true;description.maxLength=1000;
  const entry={row,name,description};fields.push(entry);
  courseButton(row,'기준 삭제',()=>{fields.splice(fields.indexOf(entry),1);row.remove()});
 }
 rubric.criteria.forEach(add);courseButton(form,'기준 추가',()=>add());
 courseEl('p','기준은 1~8개까지 정할 수 있습니다. 동료 첨삭 자동 배정 전에 저장하세요.',form);
 const submit=courseEl('button','평가 기준표 저장',form);submit.type='submit';
 form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{
  await api('course',{action:'rubricSet',assignment:a.id,rev:rubric.rev,criteria:fields.map(f=>({name:f.name.value.trim(),description:f.description.value.trim()}))});
  await showCourse();$('courseStatus').textContent='평가 기준표를 저장했습니다. 학생도 같은 기준을 볼 수 있습니다.';
 }catch(error){$('courseStatus').textContent=error.message}finally{submit.disabled=false}};
}
