// BEGIN PEER COMMENTS UI
function renderPeerComments({parent,body,text,review,editable,onSave}){
 const items=peerItems(review).map(v=>({...v})),form=courseEl('form',undefined,parent),heading=courseEl('h4','',form);
 const status=courseEl('p','',form);status.setAttribute('role','status');
 const toolbar=courseEl('div',undefined,form),list=courseEl('div',undefined,form);
 let busy=false,submit;
 function button(parent,label,fn){const b=courseEl('button',label,parent);b.type='button';b.onclick=()=>{if(busy)return;status.textContent='';try{fn()}catch(e){status.textContent=e.message}};return b;}
 function add(item){if(items.length>=30)throw Error('코멘트는 최대 30개까지 추가할 수 있습니다.');items.push({id:crypto.randomUUID(),feedback:'',...item});draw();list.lastElementChild?.querySelector('textarea')?.focus();}
 if(editable){
  courseEl('p','원고에서 문장을 드래그한 뒤 ‘선택 구절에 코멘트 추가’를 누르세요. 다른 문장도 같은 방법으로 추가할 수 있습니다.',form);
  button(toolbar,'선택 구절에 코멘트 추가',()=>{const prefix=body.value.length-text.length,start=body.selectionStart-prefix,end=body.selectionEnd-prefix;if(start<0||end>text.length||end<=start)throw Error('원고 본문에서 코멘트를 달 구절을 먼저 드래그하세요.');const raw=text.slice(start,end),quote=raw.trim();if(!quote||quote.length>1000)throw Error('본문에서 1~1,000자의 구절을 선택하세요.');const at=start+raw.indexOf(quote);add({quote,start:at,end:at+quote.length});});
  button(toolbar,'전체 글에 코멘트 추가',()=>add({quote:''}));
  courseEl('p','추가·수정·삭제한 코멘트는 아래 저장·완료를 눌러야 전달됩니다.',form);
  submit=courseEl('button','코멘트 저장·완료',form);submit.type='submit';
  form.onsubmit=async e=>{e.preventDefault();if(busy)return;try{const packed=packPeerItems({items},text,review);busy=true;for(const el of form.querySelectorAll('button,textarea'))el.disabled=true;await onSave(packed.items);status.textContent=items.length+'개의 코멘트를 저장하고 첨삭을 완료했습니다.';}catch(error){status.textContent=error.message}finally{busy=false;for(const el of form.querySelectorAll('button,textarea'))el.disabled=false;submit.disabled=!items.length;}};
 }
 function draw(){
  heading.textContent='구절별 코멘트 · '+items.length;list.replaceChildren();if(!items.length)courseEl('p','아직 코멘트가 없습니다.',list);
  items.forEach((item,i)=>{const card=courseEl('section',undefined,list);card.style.cssText='padding:16px;margin:12px 0;border:1px solid #d5e0db;border-radius:12px;background:#f8faf9';courseEl('strong','코멘트 '+(i+1),card);
   if(item.quote){courseEl('blockquote',item.quote,card).style.cssText='margin:10px 0;padding-left:12px;border-left:3px solid #519188;white-space:pre-wrap';button(card,'구절 '+(i+1)+' 원문에서 보기',()=>{const start=Number.isInteger(item.start)?item.start:text.indexOf(item.quote),prefix=body.value.length-text.length;if(start<0)return;body.focus();body.setSelectionRange(prefix+start,prefix+start+item.quote.length);});}else courseEl('p','전체 글에 대한 의견',card);
   if(editable){const label=courseEl('label','코멘트 '+(i+1)+' 내용',card),input=courseEl('textarea',undefined,label);input.setAttribute('aria-label','코멘트 '+(i+1)+' 내용');input.value=item.feedback;input.required=true;input.maxLength=4000;input.rows=3;input.style.width='100%';input.oninput=()=>{item.feedback=input.value;};button(card,'코멘트 '+(i+1)+' 삭제',()=>{items.splice(i,1);draw();});}else courseEl('p',item.feedback,card).style.whiteSpace='pre-wrap';
  });if(submit)submit.disabled=!items.length;
 }
 draw();return form;
}
// END PEER COMMENTS UI
