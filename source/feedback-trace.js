// Track UTF-16 offsets in the same coordinate system as textarea and edit history.
function trackFeedback(events,sources){
 const stages=new Map(),active=[],results=new Map(),legacy=[];
 let text='',budget=6000000;
 for(const s of sources){
  if((!s.quote&&!s.point)||(s.quote==='글 전체'&&s.key[0]==='comment'&&s.end===s.start)){results.set(s,{state:'전체 의견'});continue}
  if(!Number.isInteger(s.step)){legacy.push(s);continue}
  if(!stages.has(s.step))stages.set(s.step,[]);
  stages.get(s.step).push(s);
 }
 function begin(i){
  for(const s of stages.get(i)||[]){
   let a=s.start;
   const exact=Number.isInteger(a)&&a>=0&&a<=text.length&&text.slice(a,a+s.quote.length)===s.quote;
   if(!exact){
    a=s.quote?text.indexOf(s.quote):-1;
    if(a<0||text.indexOf(s.quote,a+1)!==-1){results.set(s,{state:'위치 확인 필요'});continue}
   }
   const t={s,a,b:a+s.quote.length,estimated:!exact,changes:0,prior:0,point:s.point&&!s.quote};
   active.push(t);results.set(s,t);
  }
 }
 begin(0);
 for(let i=0;i<events.length;i++){
  const e=events[i],x=e.at,y=x+e.del,len=e.add.length,delta=len-e.del;
  if(e.del||len)for(const t of active){
   const {a,b}=t;
   if(!e.del&&x===b&&(t.typing||t.point)){
    t.b+=len;t.typing=true;
   }else if(y<=a){
    t.a+=delta;t.b+=delta;t.typing=false;continue;
   }else if(x>=b){t.typing=false;continue}
   else{
    if(x<a||y>b)t.wide=true;
    t.a=Math.min(a,x);
    t.b=Math.max(x+len,b+delta);
    t.typing=y>=b;
   }
   if(t.s.completed&&e.time<t.s.completed)t.prior++;
   else t.changes++;
   t.last=i+1;
  }
  text=text.slice(0,x)+e.add+text.slice(y);
  begin(i+1);
  if(legacy.length&&budget>0){
   for(const s of legacy){
    if(!s.quote||s.quote==='글 전체'||budget<=0)continue;
    budget-=text.length;
    const at=text.indexOf(s.quote);
    if(at<0)continue;
    if(text.indexOf(s.quote,at+1)!==-1){s.ambiguous=true;continue}
    if(!results.has(s)){
     const t={s,a:at,b:at+s.quote.length,estimated:true,changes:0,prior:0};
     active.push(t);results.set(s,t);
    }
   }
  }
 }
 for(const s of sources){
  const t=results.get(s);
  if(!t||s.ambiguous){results.set(s,{state:'위치 확인 필요'});continue}
  if(t.state)continue;
  t.current=text.slice(t.a,t.b);
  t.left=text.slice(Math.max(0,t.a-34),t.a);t.right=text.slice(t.b,t.b+34);
  t.state=t.current===s.quote?(t.changes+t.prior?'원문 복귀':'동일'):t.current?'수정':'삭제';
 }
 return results;
}
function showFeedbackTrace(card,s,t){
 const block=courseEl('div',undefined,card);block.className='traceBlock';
 const badge=courseEl('strong',t.state,block);badge.className='traceBadge';
 if(t.current===undefined){
  courseEl('p',t.state==='전체 의견'?'지정한 구절이 없는 의견입니다.':'구절이 반복되거나 위치 기록이 부족해 자동으로 연결하지 못했습니다.',block);return;
 }
 if(t.estimated||t.wide)courseEl('small',t.estimated?'위치 추정 · 정확한 첨삭 위치나 시점이 없어 참고용으로만 표시합니다.':'주변 문장까지 함께 편집한 범위입니다.',block);
 const pair=courseEl('div',undefined,block);pair.className='tracePair';
 const original=courseEl('div',undefined,pair),current=courseEl('div',undefined,pair);
 courseEl('small','첨삭 대상 구절',original);courseEl('small','현재 구절',current);
 const before=courseEl('p','',original),after=courseEl('p','',current);
 renderRevisionRuns(s.quote,t.current,before,after);
 if(!s.quote)before.textContent='(삽입 위치)';
 if(!t.current)after.textContent=s.quote?'(삭제됨)':'(삽입 없음)';
 const context=courseEl('details',undefined,block);courseEl('summary','현재 문맥 보기',context);
 const line=courseEl('p',t.left,context);courseEl('mark',t.current||'〔위치〕',line);line.append(document.createTextNode(t.right));
 if(t.prior)courseEl('small','동료 첨삭 완료 전에도 이 구절에 편집 기록이 있습니다.'+(t.changes?'':' 완료 후에는 추가 변경이 없습니다.'),block);
 if(t.last)courseEl('small','마지막 관련 편집 · '+t.last+'단계',block);
}
