// BEGIN FEEDBACK SEND
const feedbackStatus=document.createElement('p');feedbackStatus.id='feedbackSendStatus';feedbackStatus.setAttribute('role','status');$('send').after(feedbackStatus);$('send').type='button';
let feedbackSending=false,feedbackSendingPaper='',feedbackDraft=null;
function feedbackDraftKey(id=seat.value){return 'munjang-unsent-feedback:'+JSON.stringify([state?.room,id]);}
function rememberFeedbackDraft(){if(!teacher||!seat.value)return;try{if(feedbackDraft)sessionStorage.setItem(feedbackDraftKey(),JSON.stringify(feedbackDraft));else sessionStorage.removeItem(feedbackDraftKey());}catch{}}
function restoreFeedbackDraft(){feedbackDraft=null;feedbackStatus.textContent='';if(!teacher||!seat.value)return;try{feedbackDraft=JSON.parse(sessionStorage.getItem(feedbackDraftKey())||'null');}catch{}if(feedbackDraft&&typeof feedbackDraft.text==='string'){$('msg').value=feedbackDraft.text;feedbackStatus.textContent='전송을 완료하지 못한 의견을 복원했습니다.';updateFeedbackDelivery();}}
$('msg').addEventListener('input',()=>{feedbackDraft=$('msg').value?{text:$('msg').value}:null;rememberFeedbackDraft();});
function updateFeedbackDelivery(){if(!teacher||!feedbackDraft?.id||queue.has(key('comments')))return;if(!get('comments').some(c=>c.id===feedbackDraft.id))return;if($('msg').value.trim()===feedbackDraft.text)$('msg').value='';feedbackDraft=null;rememberFeedbackDraft();feedbackStatus.textContent='의견을 저장했습니다.';}
function renderComments(){ $('comments').textContent=get('comments').map(c=>'「'+c.anchor+'」\n'+c.text).join('\n\n')||'아직 받은 의견이 없습니다.';memoComments();}
$('send').onclick=async()=>{
 if(feedbackSending)return;const text=$('msg').value.trim(),paper=seat.value;if(!text)return;
 if(!teacher||!paper||locked){feedbackStatus.textContent='저장 상태와 선택한 원고를 확인하세요. 의견은 입력칸에 남아 있습니다.';return;}
 feedbackSending=true;feedbackSendingPaper=paper;$('send').disabled=true;$('msg').readOnly=true;seat.disabled=true;feedbackStatus.textContent='의견 저장 중…';
 try{
  const until=Date.now()+15000;while(working&&Date.now()<until)await new Promise(r=>setTimeout(r,40));
  if(working||seat.value!==paper||locked)throw Error('동기화가 끝난 뒤 다시 시도하세요.');
  if(!feedbackDraft?.id||feedbackDraft.text!==text)feedbackDraft={id:crypto.randomUUID(),text,start:body.selectionStart,end:body.selectionEnd,step:typeof pos==="number"?pos:get("edits").length,anchor:body.value.slice(body.selectionStart,body.selectionEnd)||'글 전체'};
  rememberFeedbackDraft();
  if(!get('comments').some(c=>c.id===feedbackDraft.id)){
   if(!put('comments',[...get('comments'),{...feedbackDraft}]))throw Error('의견을 저장 대기열에 넣지 못했습니다.');
  }
  renderComments();await tick();updateFeedbackDelivery();
  if(feedbackDraft)throw Error('아직 저장되지 않았습니다. 연결 상태를 확인하세요.');
 }catch(e){feedbackStatus.textContent=e.message+' 작성한 의견은 보관되어 있습니다.';}
 finally{feedbackSending=false;feedbackSendingPaper='';$('send').disabled=false;$('msg').readOnly=false;seat.disabled=false;}
};
// END FEEDBACK SEND
