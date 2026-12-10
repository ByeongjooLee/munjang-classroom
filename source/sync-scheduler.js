// BEGIN SYNC SCHEDULER
let autoFailureCount=0,autoRetryAt=0;
function syncSucceeded(){autoFailureCount=0;autoRetryAt=0;}
function syncFailed(){autoRetryAt=Date.now()+Math.min(60000,4000*2**Math.min(++autoFailureCount,4));}
let autoLastInput=0,autoFirstPending=0,autoNextWrite=0,autoNextRead=0;
const scheduledPut=put;put=function(kind,data){const empty=!queue.size,result=scheduledPut(kind,data);if(result){autoLastInput=Date.now();if(empty)autoFirstPending=autoLastInput;}return result;};
function automaticSyncDecision({now,hasState,hidden,pending,lastInput,firstPending,nextWrite,nextRead,teacher,demo}){
 if(!hasState)return now>=nextRead?'read':'idle';
 if(pending&&now>=nextWrite&&(hidden||now-lastInput>=1200||now-firstPending>=8000))return 'write';
 if(!hidden&&now>=nextRead)return 'read';
 return 'idle';
}
async function automaticSync(){
 if(working||locked||composing||Date.now()<autoRetryAt)return;const now=Date.now(),decision=automaticSyncDecision({now,hasState:!!state,hidden:document.hidden,pending:!!queue.size,lastInput:autoLastInput,firstPending:autoFirstPending,nextWrite:autoNextWrite,nextRead:autoNextRead,teacher,demo:demoMode});
 if(decision==='write'){autoNextWrite=now+4000;await tick({writeOnly:true});}
 else if(decision==='read'){autoNextRead=now+(demoMode?4000:teacher?10000:30000);await tick({readOnly:true});}
}
setInterval(automaticSync,1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(queue.size)tick({writeOnly:true});}else{autoNextRead=0;automaticSync();}});
window.addEventListener('focus',()=>{if(!document.hidden&&Date.now()>autoNextRead-2000)automaticSync();});
// END SYNC SCHEDULER
