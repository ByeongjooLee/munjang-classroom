// BEGIN RECOVERY UI
const recoveryOpen=document.createElement('button');recoveryOpen.type='button';recoveryOpen.textContent='학생 아이디 찾기·비밀번호 재설정';document.querySelector('main').append(recoveryOpen);
const recoveryDialog=document.createElement('dialog');recoveryDialog.style.width='min(480px,94vw)';
recoveryDialog.innerHTML='<h2>학생 계정 복구</h2><p>교수자에게 본인 확인 후 일회용 복구 코드를 받으세요. 기존 비밀번호는 조회할 수 없습니다.</p><form id="recoveryForm"><label>강의실 이름 (방번호)<input name="room" required maxlength="80"></label><label>교수자가 발급한 복구 코드 (숫자 4자리)<input name="code" required minlength="4" maxlength="4" pattern="[0-9]{4}" inputmode="numeric" placeholder="예: 0427" autocomplete="one-time-code"></label><button type="button" id="findAccount">내 아이디 확인</button><p id="foundAccount"></p><label>새 비밀번호 (4자 이상)<input name="pass" type="password" minlength="4" maxlength="160" required autocomplete="new-password"></label><label>새 비밀번호 확인<input name="confirm" type="password" minlength="4" maxlength="160" required autocomplete="new-password"></label><button type="submit">비밀번호 재설정</button></form><p id="recoveryStatus" role="status"></p><button type="button" id="closeRecovery">닫기</button>';
document.body.append(recoveryDialog);
const recoveryForm=$('recoveryForm');
recoveryOpen.onclick=()=>{recoveryForm.reset();recoveryForm.elements.room.value=$('room').value;recoveryForm.hidden=false;$('foundAccount').textContent=$('recoveryStatus').textContent='';recoveryDialog.showModal()};
$('closeRecovery').onclick=()=>{recoveryForm.reset();recoveryDialog.close()};
recoveryDialog.addEventListener('close',()=>recoveryForm.reset());
async function recoverAccount(action){
 const fields=recoveryForm.elements;
 if(!fields.room.reportValidity()||!fields.code.reportValidity())return;
 if(action==='recover'&&fields.pass.value!==fields.confirm.value){$('recoveryStatus').textContent='새 비밀번호가 서로 다릅니다.';return}
 const buttons=[...recoveryForm.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);$('recoveryStatus').textContent='확인 중…';
 try{
  const r=await fetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,room:fields.room.value,code:fields.code.value,...(action==='recover'?{pass:fields.pass.value}:{})})});
  const result=await readApiResponse(r);$('foundAccount').textContent='내 아이디: '+result.name;
  $('recoveryStatus').textContent=action==='find'?'아이디를 확인했습니다. 비밀번호도 잊었다면 새 비밀번호를 설정하세요.':'비밀번호를 바꿨습니다. 창을 닫고 새 비밀번호로 입장하세요.';
  if(action==='recover'){show('student');$('room').value=result.room;$('who').value=result.name;recoveryForm.reset();recoveryForm.hidden=true;sessionStorage.removeItem('roomSession')}
 }catch(e){$('recoveryStatus').textContent=e.message}finally{buttons.forEach(b=>b.disabled=false)}
}
$('findAccount').onclick=()=>recoverAccount('find');recoveryForm.onsubmit=e=>{e.preventDefault();recoverAccount('recover')};
// END RECOVERY UI
