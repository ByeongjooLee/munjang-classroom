// Student responses refer to actual edit steps. Never treat a self-report as proof of a change.
const reflectionDialog=courseEl('dialog',undefined,document.body);
reflectionDialog.id='reflectionDialog';reflectionDialog.setAttribute('aria-label','첨삭 반영 기록');
let reflectionGeneration=0;
function reflectionButton(root,title,fn){
 const b=courseEl('button',title,root);b.type='button';b.onclick=fn;return b;
}
async function reflectionSources(paper){
 const list=[];
 function add(key,label,quote,text,step,legacy){
  list.push({key,label,quote:quote||'',text,step,legacy});
 }
 get('comments',paper).forEach((c,i)=>add(['comment',c.id||i],'교수자 의견',c.anchor,c.text,c.step,'comment:'+(c.id||i)));
 get('correction',paper).forEach((v,i)=>{
  for(const m of v.items||[]){
   const type=m.type||(m.start===m.end?'insert':m.text?'replace':'delete');
   const label={insert:'삽입',replace:'바꾸기',delete:'삭제',note:'의견',paragraph:'문단 나누기'}[type]||'첨삭';
   add(['mark',i,m.seq],'교수자 · '+(v.title||'첨삭본 '+(i+1)),m.original??v.base.slice(m.start,m.end),label+(m.text?' · '+m.text:''),m.step??v.step,'mark:'+m.seq);
  }
 });
 const {direct,assigned,shared}=await api('course',{action:demoMode?'directReflections':'reflectionSources',paper});
 for(const r of direct)for(const item of peerItems(r))add(['direct',r.id,item.id,item.start],'동료 · '+r.name+' · 직접 요청',item.quote,item.feedback,r.step);
 for(const r of assigned)for(const item of peerItems(r))add(['assignment',r.submission,r.reviewer,item.id,item.start],'동료 · '+r.name+' · '+r.title,item.quote,item.feedback,r.step);
 for(const r of shared)add(['shared',r.id],'동료 · '+r.name+' · 강의실 공유',r.quote,r.text);
 await Promise.all(list.map(async item=>{
  const bytes=new TextEncoder().encode(JSON.stringify([paper,item.key,item.quote,item.text]));
  item.id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 }));
 return list;
}
async function openReflections(base=0,focusId=''){
 const paper=seat.value;if(!paper||composing)return;
 stopReplay();
 const generation=++reflectionGeneration,root=reflectionDialog;
 const edited=body.value,start=body.selectionStart,end=body.selectionEnd;
 const selected=!teacher&&end>start&&end-start<=2000&&!!edited.slice(start,end).trim();
 root.replaceChildren();
 const head=courseEl('div',undefined,root);head.className='proofHead';
 courseEl('h2','첨삭 반영 기록',head);reflectionButton(head,'닫기',()=>root.close());
 courseEl('strong',seat.selectedOptions[0].text,root);
 courseEl('p',teacher?'반영 여부와 이유는 학생의 답변입니다. 연결 구절과 비교 화면은 답변 당시의 작성 이력에서 불러옵니다.':'원고를 고친 뒤 본문에서 수정한 구절을 선택하고 이 창을 열면 답변에 연결할 수 있습니다. 답변은 교수자와 본인만 봅니다.',root);
 if(selected)courseEl('blockquote','선택한 구절 · '+edited.slice(start,end),root);
 else if(!teacher&&end-start>2000)courseEl('p','구절은 2,000자까지 연결할 수 있습니다.',root);
 const status=courseEl('p','첨삭을 불러오는 중…',root);status.setAttribute('role','status');
 root.showModal();root.scrollTop=0;
 try{
  const sources=await reflectionSources(paper);
  if(generation!==reflectionGeneration||!root.open||paper!==seat.value)return;
  const list=courseEl('div',undefined,root);
  const legacy=new Map();
  get('edits',paper).forEach((event,i)=>{
   if(event.kind==='피드백 반영 완료'&&event.feedbackId)legacy.set(event.feedbackId,{event,step:i+1});
  });
  function summary(){
   const ids=new Set(get('responses',paper).map(v=>v.id));
   status.textContent=sources.length?'받은 첨삭 '+sources.length+'건 · 답변 '+sources.filter(s=>ids.has(s.id)).length+'건':'이 원고에 받은 첨삭이 없습니다.';
  }
  summary();
  function evidence(card,r){
   const events=get('edits',paper);
   courseEl('small',(r.id?'답변 시점 · ':'완료 표시 시점 · ')+courseTime(r.at)+' · '+r.step+'단계',card);
   if(r.step>events.length||(r.step&&events[r.step-1]?.time!==r.time)){courseEl('p','해당 편집 이력을 확인할 수 없습니다.',card);return}
   if(r.end>r.start){
    const extract=courseEl('details',undefined,card);
    courseEl('summary','학생이 연결한 수정 구절',extract);
    extract.ontoggle=()=>{if(extract.open&&!extract.querySelector('blockquote'))courseEl('blockquote',revisionText(events,r.step).slice(r.start,r.end),extract)};
   }
   if(!r.from)courseEl('small','비교 기준이 없어 작성 이력에서 이전 시점을 선택할 수 있습니다.',card);
   else if(r.from===r.step)courseEl('small','기준과 답변 시점이 같습니다.',card);
   reflectionButton(card,r.from?(r.id?'기준과 답변 당시 글 비교':'기준과 완료 당시 글 비교'):'작성 이력 비교',()=>{
    if(seat.value!==paper)return;
    openRevisionComparison();$('revisionFrom').value=String(r.from||Math.max(0,r.step-1));$('revisionTo').value=String(r.step);drawRevisionComparison();
   });
  }
  function draw(card,s,editing=false){
   card.replaceChildren();
   const r=get('responses',paper).find(v=>v.id===s.id);
   const old=legacy.get(s.legacy);
   const marked=old&&old.event.quote===s.quote;
   courseEl('strong',s.label+' · '+(r?.status||(marked?'기존 반영 완료 표시':'답변 전')),card);
   if(s.quote)courseEl('blockquote',s.quote,card);
   courseEl('p',s.text,card);
   if(r&&!editing){
    courseEl('p','학생 답변 · '+r.note,card);evidence(card,r);
    if(!teacher)reflectionButton(card,'답변 수정',()=>draw(card,s,true));
    return;
   }
   if(marked&&!r){
    courseEl('p','이전에 학생이 반영 완료로 표시했습니다. 별도 답변은 없습니다.',card);
    evidence(card,{at:old.event.time,time:old.event.time,step:old.step,from:s.step>0&&s.step<=old.step?s.step:0});
   }
   if(teacher)return;
   const form=courseEl('form',undefined,card);
   const choice=courseEl('select',undefined,courseEl('label','반영 여부 ',form));
   choice.append(new Option('선택하세요',''),...['반영','일부 반영','미반영','보류'].map(v=>new Option(v,v)));choice.required=true;choice.value=r?.status||'';
   const note=courseEl('textarea',undefined,courseEl('label','어떻게 고쳤나요? 반영하지 않았다면 그 이유를 적어 주세요.',form));
   note.rows=2;note.maxLength=1000;note.required=true;note.value=r?.note||'';
   const link=courseEl('input',undefined,courseEl('label','선택한 구절 연결 ',form));link.type='checkbox';link.checked=selected;link.parentElement.hidden=!selected;
   const from=s.step||base||0;
   courseEl('small',s.step?'비교 기준 · 첨삭 대상 원고 '+s.step+'단계':base?'비교 기준 · 퇴고 기준 '+base+'단계':'시점 정보가 없는 의견입니다. 필요하면 퇴고 기준을 먼저 지정하세요.',form);
   if(r)courseEl('small','다시 저장하면 답변 시점과 연결 구절이 현재 선택으로 바뀝니다.',form);
   const submit=courseEl('button','답변 저장',form);submit.type='submit';
   if(r)reflectionButton(form,'취소',()=>draw(card,s));
   const msg=courseEl('small','',form);msg.setAttribute('role','status');
   form.onsubmit=async e=>{
    e.preventDefault();
    if(teacher||seat.value!==paper||body.value!==edited||locked){msg.textContent='원고 상태가 바뀌었습니다. 내용을 복사한 뒤 다시 열어 주세요.';return}
    if(!note.value.trim()){msg.textContent='반영 내용이나 이유를 적어 주세요.';return}
    const events=get('edits'),step=events.length;
    const answer={id:s.id,status:choice.value,note:note.value.trim(),step,time:events.at(-1)?.time||0,from:Number.isSafeInteger(from)&&from<=step?from:0,at:Date.now(),start:link.checked?start:0,end:link.checked?end:0};
    const rows=get('responses').filter(v=>v.id!==s.id);rows.push(answer);
    if(rows.length>500||JSON.stringify(rows).length>450000){msg.textContent='이 원고의 답변 저장 한도에 도달했습니다.';return}
    if(!put('responses',rows)){msg.textContent='저장 상태를 확인하세요.';return}
    submit.disabled=true;msg.textContent='저장 중…';
    try{await flushCourse();if(generation===reflectionGeneration){draw(card,s);summary()}}
    catch(err){msg.textContent=err.message;submit.disabled=false}
   };
  }
  if(focusId)sources.sort((a,b)=>Number(b.legacy===focusId)-Number(a.legacy===focusId));
  for(const s of sources)draw(courseEl('section',undefined,list),s);
  const current=new Set(sources.map(s=>s.id));
  for(const r of get('responses',paper).filter(v=>!current.has(v.id))){
   const card=courseEl('section',undefined,list);
   courseEl('strong','변경되었거나 삭제된 이전 의견 · '+r.status,card);courseEl('p',r.note,card);evidence(card,r);
  }
 }catch(err){status.textContent=err.message}
}
// END REFLECTIONS
