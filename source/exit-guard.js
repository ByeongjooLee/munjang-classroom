// The editor's local history variable contains writing events, not browser navigation.
{
 const browserHistory=window.history,guardKey='munjangEditorEntry';
 const dialog=document.createElement('dialog');
 dialog.id='exitClassroom';
 dialog.setAttribute('aria-labelledby','exitTitle');
 dialog.setAttribute('aria-describedby','exitNote');
 dialog.innerHTML='<h2 id="exitTitle">정말로 나가시겠습니까?</h2><p id="exitNote"></p><p id="exitStatus" role="status"></p><div><button type="button" autofocus id="stayHere">계속 작성하기</button><button type="button" id="leaveHere">나가기</button></div>';
 document.body.append(dialog);
 const stay=$('stayHere'),leave=$('leaveHere'),status=$('exitStatus');
 let saving=false,leaving=false,previousFocus=null;
 function arm(){
  try{
   if('scrollRestoration' in browserHistory)browserHistory.scrollRestoration='manual';
   if(browserHistory.state?.[guardKey]==='active')return;
   if(browserHistory.state?.[guardKey]!=='base')browserHistory.replaceState({[guardKey]:'base'},'');
   browserHistory.pushState({[guardKey]:'active'},'');
  }catch{/* beforeunload still protects unsaved edits when history is unavailable. */}
 }
 function ask(){
  if(leaving||dialog.open)return;
  previousFocus=document.activeElement;
  const board=document.body.classList.contains('overview');
  stay.textContent=board?'강의실에 머물기':teacher?'계속 검토하기':'계속 작성하기';
  $('exitNote').textContent='나가면 원고 변경 사항을 저장하고 '+(demoMode?'체험을 종료합니다.':'로그인 화면으로 이동합니다.')+' 보내지 않은 의견이나 미완성 양식은 제출되지 않습니다.';
  status.textContent='';
  dialog.showModal();stay.focus({preventScroll:true});
 }
 stay.onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(saving)e.preventDefault()};
 dialog.onclose=()=>{
  if(!leaving&&previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
 };
 $('role').onclick=ask;
 function returnToLogin(){location.replace('/')}
 window.addEventListener('popstate',event=>{
  if(event.state?.[guardKey]!=='base')return;
  if(leaving){returnToLogin();return}
  arm();ask();
 });
 window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  if(leaving||(!demoMode&&!sessionStorage.getItem('roomSession'))){returnToLogin();return}
  arm();
 });
 arm();
 leave.onclick=async()=>{
  if(saving||leaving)return;
  saving=stay.disabled=leave.disabled=true;
  status.textContent='저장 상태를 확인하고 있습니다.';
  try{
   const until=Date.now()+15000;
   while((working||feedbackSending||composing)&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,50));
   if(working||feedbackSending||composing)throw Error('작성이나 저장이 끝난 후 다시 시도해 주세요.');
   if(queue.size)await tick({writeOnly:true});
   if(queue.size||unconfirmedWrites.size)throw Error('원고가 저장되지 않아 나가지 않았습니다. 연결 상태를 확인해 주세요.');
   if(!demoMode){
    try{await api('logout',{})}catch(e){if(e.code!==401)throw e}
    sessionStorage.removeItem('roomSession');
   }
   leaving=true;
   status.textContent='강의실에서 나가는 중입니다.';
   // Consume the extra entry before replacing the base, so Back cannot reopen a logged-out editor.
   if(browserHistory.state?.[guardKey]==='active'){
    browserHistory.back();
    setTimeout(returnToLogin,1000);
   }else returnToLogin();
  }catch(error){
   saving=stay.disabled=leave.disabled=false;
   status.textContent=error.message||'나가지 못했습니다. 다시 시도해 주세요.';
   stay.focus({preventScroll:true});
  }
 };
}
