// BEGIN DIRECT PEER
const directDialog=document.createElement('dialog');directDialog.id='directDialog';directDialog.setAttribute('aria-labelledby','directTitle');directDialog.style.cssText='width:min(880px,94vw);max-height:90vh;overflow:auto';directDialog.innerHTML='<div style="display:flex;justify-content:space-between;gap:16px;align-items:center"><h2 id="directTitle">동료 첨삭</h2><button id="directClose" type="button">닫기</button></div><p id="directStatus" role="status"></p><div id="directContent"></div>';document.body.append(directDialog);
let directGeneration=0;directDialog.addEventListener('cancel',()=>{directGeneration++});
$('directClose').onclick=()=>{directGeneration++;directDialog.close()};
const directStatus=r=>r.canceled?'요청 취소':r.completed?'첨삭 완료':'첨삭 대기';
function directButton(parent,label,action){const b=courseEl('button',label,parent);b.type='button';b.onclick=async()=>{b.disabled=true;$('directStatus').textContent='';try{await action()}catch(e){$('directStatus').textContent=e.message}finally{b.disabled=false}};return b;}
async function showDirectPeers(){
 stopReplay();if(!state)return;if(!directDialog.open)directDialog.showModal();const generation=++directGeneration;$('directStatus').textContent='불러오는 중';
 try{const data=await api('course',{action:'directList'});if(generation!==directGeneration)return;const root=$('directContent');root.replaceChildren();$('directStatus').textContent='';refreshDirectNotifications(true);
  courseEl('p','원하는 동료에게 원고를 보내고 의견을 받아 보세요. 과제 자동 배정은 과제·제출에서 확인합니다.',root);
  const links=courseEl('div',undefined,root);directButton(links,'요청 새로고침',showDirectPeers);directButton(links,'과제 자동 배정·받은 과제',()=>{directDialog.close();return showCourse()});
  if(!teacher)directButton(links,'강의실 전체 공유',()=>{directDialog.close();return openActivity('peer')});
  if(demoMode)courseEl('p','체험 자료입니다. 보낸 요청과 받은 요청 예시를 확인하고, 받은 원고에 직접 첨삭해 보세요.',root);
  if(!teacher){
   const box=courseEl('section',undefined,root);courseEl('h3','동료 선택해서 보내기',box);
   const form=courseEl('form',undefined,box),pl=courseEl('label','보낼 내 원고 ',form),paper=courseEl('select',undefined,pl);paper.setAttribute('aria-label','보낼 내 원고');
   for(const m of state.members)paper.append(new Option(m.name,m.id));paper.value=seat.value;
   const ml=courseEl('label','받을 동료 ',form),member=courseEl('select',undefined,ml);member.setAttribute('aria-label','받을 동료');member.required=true;member.append(new Option('동료를 선택하세요',''));for(const m of data.members)member.append(new Option(m.name,m.id));
   courseEl('p','보내는 시점의 본문·제목·저자·목차·각주를 보존합니다. 선택한 동료와 교수자만 볼 수 있으며, 이후 수정한 글은 다시 보내야 합니다.',form);
   const send=courseEl('button','선택한 동료에게 보내기',form);send.type='submit';send.disabled=!data.members.length||!state.members.length;if(!data.members.length)courseEl('p','아직 같은 강의실에 다른 학생이 없습니다.',form);
   let pending;
   form.onsubmit=async e=>{e.preventDefault();send.disabled=true;try{const paperId=paper.value,reviewer=member.value;await flushCourse();const revision=cache.get(key('edits',paperId))?.rev||0,layoutRev=cache.get(key('layout',paperId))?.rev||0,signature=JSON.stringify([paperId,reviewer,revision,layoutRev]);if(pending?.signature!==signature)pending={signature,requestId:crypto.randomUUID()};await api('course',{action:'directSend',paper:paperId,reviewer,revision,layoutRev,requestId:pending.requestId});pending=null;await showDirectPeers();$('directStatus').textContent='첨삭을 요청했습니다. 같은 버전을 같은 동료에게 중복해서 보내지는 않습니다.';}catch(error){$('directStatus').textContent=error.message}finally{send.disabled=false}};
  }
  const groups=teacher?[['강의실 지정 첨삭 현황',data.requests]]:[['받은 요청',data.requests.filter(r=>r.reviewer===state.id)],['보낸 요청',data.requests.filter(r=>r.owner===state.id)]];
  for(const [title,requests] of groups){courseEl('h3',title+' · '+requests.length,root);if(!requests.length)courseEl('p','아직 요청이 없습니다.',root);for(const r of requests){const card=courseEl('section',undefined,root);card.style.cssText='padding:16px;margin:12px 0;border:1px solid #d8e2df;border-radius:12px;background:#fff';courseEl('h4',r.title,card);const notice=courseEl('strong','',card);notice.dataset.directNotice=r.id;notice.style.cssText='color:#9d3e15;font-size:13px';notice.textContent=!teacher&&!r.canceled&&(r.reviewer===state.id?r.seen<0:r.completed&&r.seen<r.rev)?(r.reviewer===state.id?'새 첨삭 요청':'새 첨삭 완료') : ''; courseEl('p',r.ownerName+' → '+r.reviewerName+' · '+directStatus(r),card);courseEl('small',courseTime(r.created),card);const actions=courseEl('div',undefined,card);if(!r.canceled||teacher||r.owner===state.id)directButton(actions,!teacher&&r.reviewer===state.id&&!r.canceled?(r.completed?'첨삭 확인·수정':'원고 읽고 첨삭하기'):'보낸 원고·의견 보기',()=>openDirectReview(r.id));if(!teacher&&r.owner===state.id&&!r.completed&&!r.canceled)directButton(actions,'요청 취소',async()=>{await api('course',{action:'directCancel',id:r.id});await showDirectPeers()});}}
 }catch(e){if(generation===directGeneration)$('directStatus').textContent=e.message}
}
async function openDirectReview(id){
 const r=await api('course',{action:'directRead',id}),root=$('directContent');root.replaceChildren();directButton(root,'요청 목록으로',showDirectPeers);courseEl('h3',r.title,root);courseEl('p',r.ownerName+' → '+r.reviewerName+' · '+directStatus(r)+' · '+courseTime(r.created),root);
 courseEl('p','보낸 시점의 원고입니다. 본문은 읽기 전용이며 원본을 직접 수정하지 않습니다.',root);
 const label=courseEl('label','첨삭 요청 원고',root),body=courseEl('textarea',undefined,label);body.setAttribute('aria-label','첨삭 요청 원고');body.value=[...manuscriptHeading(r.snapshot.layout),'',r.snapshot.text].join('\n');body.readOnly=true;body.rows=12;body.style.width='100%';
 const ids=[...new Set([...r.snapshot.text.matchAll(/〔(\d+)〕/g)].map(m=>m[1]))];courseEl('p',ids.map(n=>'〔'+n+'〕 '+(r.snapshot.notes[n]||'출처 미등록')).join('\n'),root).style.whiteSpace='pre-wrap';
 const canWrite=!teacher&&r.reviewer===state.id&&!r.canceled,form=courseEl('form',undefined,root),ql=courseEl('label','의견을 남길 구절 (선택)',form),quote=courseEl('textarea',undefined,ql);quote.setAttribute('aria-label','지정 첨삭 구절');quote.value=r.quote;quote.maxLength=1000;quote.rows=2;quote.style.width='100%';quote.readOnly=!canWrite;
 if(canWrite)directButton(form,'선택 구절 가져오기',()=>{quote.value=body.value.slice(body.selectionStart,body.selectionEnd)});
 const fl=courseEl('label','동료에게 전할 의견',form),feedback=courseEl('textarea',undefined,fl);feedback.setAttribute('aria-label','지정 첨삭 의견');feedback.value=r.feedback;feedback.required=true;feedback.maxLength=4000;feedback.rows=5;feedback.style.width='100%';feedback.readOnly=!canWrite;
 if(canWrite){courseEl('p','저장·완료를 누르면 작성자와 교수자에게 의견이 보입니다. 입력 중인 내용은 자동 저장되지 않습니다.',form);const submit=courseEl('button',r.completed?'첨삭 수정 저장·완료':'첨삭 저장·완료',form);submit.type='submit';form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{const result=await api('course',{action:'directSave',id:r.id,quote:quote.value,feedback:feedback.value,rev:r.rev});r.rev=result.rev;submit.textContent='첨삭 수정 저장·완료';$('directStatus').textContent='첨삭을 저장하고 완료했습니다.';}catch(error){$('directStatus').textContent=error.message}finally{submit.disabled=false}};}
 if(!teacher&&!r.canceled&&(r.reviewer===state.id||r.completed)){try{await api('course',{action:'directSeen',id:r.id,version:r.reviewer===state.id?0:r.rev});await refreshDirectNotifications(true);}catch{$('directStatus').textContent='원고를 열었습니다. 알림 읽음 처리는 연결 후 다시 확인해 주세요.';}}
}
$('peerTab').onclick=showDirectPeers;
const directSync=syncManuscriptDetails;syncManuscriptDetails=function(){directSync();$('peerTab').hidden=false;refreshDirectNotifications();};

const peerBadge=document.createElement('span');peerBadge.id='peerNotificationBadge';peerBadge.hidden=true;peerBadge.style.cssText='margin-left:6px;background:#b34d22;color:white;border-radius:999px;padding:2px 6px;font-size:12px';$('peerTab').append(peerBadge);
const peerNotice=document.createElement('button');peerNotice.id='peerNotificationBanner';peerNotice.type='button';peerNotice.hidden=true;peerNotice.style.cssText='display:block;margin:8px 16px;padding:10px 16px;background:#fff4e9;border:1px solid #edcbb1;border-radius:10px;color:#713d20;text-align:left;max-width:calc(100% - 32px)';peerNotice.setAttribute('aria-live','polite');document.querySelector('header').after(peerNotice);peerNotice.onclick=showDirectPeers;
let directNotificationBusy=false,directNotificationNext=0,directNotificationScope='';
function paintDirectNotifications(items){
 const requested=items.filter(i=>i.kind==='request').length,completed=items.length-requested;
 peerBadge.hidden=!items.length;peerBadge.textContent=String(items.length);$('peerTab').setAttribute('aria-label',items.length?'동료 첨삭 · 새 알림 '+items.length+'개':'동료 첨삭');
 peerNotice.hidden=!items.length;peerNotice.style.display=items.length?'block':'none';const message=[requested?'새 첨삭 요청 '+requested+'건':'',completed?'새 첨삭 완료 '+completed+'건':''].filter(Boolean).join(' · ');if(peerNotice.textContent!==message+' — 확인하기')peerNotice.textContent=message+' — 확인하기';
 for(const el of document.querySelectorAll('[data-direct-notice]')){const item=items.find(i=>i.id===el.dataset.directNotice);el.textContent=item?(item.kind==='request'?'새 첨삭 요청':'새 첨삭 완료'):'';}
}
async function refreshDirectNotifications(force=false){
 if(!state)return;const scope=JSON.stringify([demoMode,state.room,state.id,teacher]);if(scope!==directNotificationScope){directNotificationScope=scope;directNotificationNext=0;paintDirectNotifications([]);}
 if(teacher){paintDirectNotifications([]);return;}if(directNotificationBusy||document.hidden||(!force&&Date.now()<directNotificationNext))return;
 directNotificationBusy=true;directNotificationNext=Date.now()+4000;
 try{const data=await api('course',{action:'directNotifications'});if(scope===directNotificationScope){paintDirectNotifications(data.items);$('peerTab').title='새 요청과 완료 알림을 4초 간격으로 확인합니다.';}}
 catch{directNotificationNext=Date.now()+15000;$('peerTab').title='알림 확인이 지연되고 있습니다. 연결되면 다시 확인합니다.';}finally{directNotificationBusy=false;}
}
setInterval(refreshDirectNotifications,4000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDirectNotifications(true)});window.addEventListener('focus',()=>refreshDirectNotifications(true));

const directDemoCourse=demoCourse;demoCourse=function(x,d,admin){if(x.action?.startsWith('direct'))return demoDirectPeer(x,d,admin);return directDemoCourse(x,d,admin)};
function demoDirectPeer(x,d,admin){
 const uid='d0',save=()=>sessionStorage.setItem('munjang-example-v3',JSON.stringify(d));
 const snapshot=paper=>{const doc=d.docs.find(v=>v.id===paper&&v.kind==='edits'),events=doc?.data||[],notes={};for(const e of events)if(e.note)notes[e.note.id]=e.note.text;return {text:revisionText(events,events.length),notes,layout:structuredClone(d.docs.find(v=>v.id===paper&&v.kind==='layout')?.data||[]),revision:doc?.rev||0,step:events.length};};
 if(!d.directRequests){d.directRequests=[];for(const [owner,reviewer,completed] of [['d1','d0',0],['d0','d2',Date.now()]]){const snap=snapshot(owner);if(!d.members.some(m=>m.id===owner)||!d.members.some(m=>m.id===reviewer)||!snap.text)continue;d.directRequests.push({id:'demo-direct-'+owner,owner,reviewer,paper:owner,revision:snap.revision,layout_rev:0,snapshot:snap,title:snap.layout[2]?.title||'체험 원고',created:Date.now()-60000,canceled:0,completed,quote:'',feedback:completed?'장면이 잘 떠오릅니다. 마지막 문장에 관찰한 내용을 한 가지 더 넣어 보면 좋겠습니다.':'',rev:completed?1:0});}save();}
 d.directSeen??={};
 if(x.action==='directNotifications')return {items:admin?[]:d.directRequests.filter(r=>!r.canceled&&(r.reviewer===uid?d.directSeen[r.id]===undefined:r.owner===uid&&r.completed&&(d.directSeen[r.id]??-1)<r.rev)).map(r=>({id:r.id,kind:r.reviewer===uid?'request':'completed',version:r.reviewer===uid?0:r.rev}))};
 const named=r=>({...r,seen:d.directSeen[r.id]??-1,ownerName:d.members.find(m=>m.id===r.owner)?.name.split(' · ')[0]||'',reviewerName:d.members.find(m=>m.id===r.reviewer)?.name.split(' · ')[0]||''});
 if(x.action==='directList')return {members:d.members.filter(m=>m.id===m.owner&&m.id!==uid).map(m=>({id:m.id,name:m.name.split(' · ')[0]})),requests:d.directRequests.filter(r=>admin||r.owner===uid||r.reviewer===uid).sort((a,b)=>b.created-a.created).map(r=>{const {snapshot,...v}=named(r);return v})};
 if(x.action==='directSend'){
  if(admin)throw Error('학생 체험에서 첨삭을 요청하세요.');if(x.reviewer===uid||!d.members.some(m=>m.id===x.reviewer&&m.id===m.owner))throw Error('다른 학생을 선택하세요.');const paper=d.members.find(m=>m.id===x.paper&&m.owner===uid);if(!paper||paper.trashed)throw Error('내 원고를 선택하고 휴지통에서 복원하세요.');const snap=snapshot(x.paper),layoutRev=d.docs.find(v=>v.id===x.paper&&v.kind==='layout')?.rev||0;if(snap.revision!==x.revision||layoutRev!==x.layoutRev)throw Error('최신 원고 저장을 확인하세요.');if(!snap.text.trim())throw Error('빈 원고는 보낼 수 없습니다.');const old=d.directRequests.find(r=>r.id===x.requestId||(!r.canceled&&r.paper===x.paper&&r.reviewer===x.reviewer&&r.revision===x.revision&&r.layout_rev===x.layoutRev));if(old)return {id:old.id};d.directRequests.push({id:x.requestId,owner:uid,reviewer:x.reviewer,paper:x.paper,revision:x.revision,layout_rev:x.layoutRev,snapshot:snap,title:snap.layout[2]?.title||'제목 없는 글',created:Date.now(),canceled:0,completed:0,quote:'',feedback:'',rev:0});save();return {id:x.requestId};
 }
 const row=d.directRequests.find(r=>r.id===x.id&&(admin||r.owner===uid||r.reviewer===uid));if(!row)throw Error('첨삭 요청을 찾을 수 없습니다.');
 if(x.action==='directCancel'){if(admin||row.owner!==uid||row.completed)throw Error('내가 보낸 대기 중 요청만 취소할 수 있습니다.');row.canceled=Date.now();save();return {ok:true};}
 if(row.canceled&&!admin&&row.owner!==uid)throw Error('취소된 요청입니다.');if(x.action==='directSeen'){if(admin||!Number.isSafeInteger(x.version)||x.version<0||x.version>(row.reviewer===uid?0:row.rev)||(row.owner===uid&&!row.completed))throw Error('확인한 알림 버전을 확인하세요.');d.directSeen[row.id]=Math.max(d.directSeen[row.id]??-1,x.version);save();return {ok:true};}if(x.action==='directRead')return structuredClone(named(row));
 if(x.action==='directSave'){if(admin||row.reviewer!==uid)throw Error('지정된 동료만 첨삭할 수 있습니다.');if(x.rev!==row.rev)throw Error('첨삭이 변경되었습니다. 다시 열어 주세요.');const feedback=x.feedback?.trim(),quote=x.quote?.trim()||'';if(!feedback||feedback.length>4000||quote.length>1000||(quote&&!row.snapshot.text.includes(quote)))throw Error('의견과 본문 구절을 확인하세요.');Object.assign(row,{feedback,quote,completed:Date.now(),rev:row.rev+1});save();return {rev:row.rev};}throw Error('요청을 확인하세요.');
}
// END DIRECT PEER
