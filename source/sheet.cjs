// Shared by the editor, local server and Worker. No HTML or executable styles.
const answerToken='[[답변]]';
function sheetText(blocks){
 let total=0;
 function flatten(nodes,parent,depth){
  if(!Array.isArray(nodes)||depth>14)throw Error('양식 구조를 확인하세요.');
  return nodes.map(n=>{
   if(++total>5000||!n||!({root:['p','table'],table:['tr'],tr:['td'],td:['p','table'],p:['run','answer']})[parent]?.includes(n.tag))throw Error('지원하지 않는 양식 구조입니다.');
   if(n.tag==='answer')return answerToken;
   if(n.tag==='run'){
    if(typeof n.text!=='string'||n.text.includes(answerToken))throw Error('문항을 확인하세요.');
    return n.text;
   }
   return flatten(n.children,n.tag,depth+1);
  }).join(parent==='p'?'':parent==='tr'?'  |  ':'\n');
 }
 return flatten(blocks,'root',0).trim();
}
function validSheet(form,text){
 try{
  const size=JSON.stringify(form).length;
  const count=text.split(answerToken).length-1;
  return size<=180000&&count>0&&count<=150&&sheetText(form)===text;
 }catch{return false}
}
function sheetState(events,end=events.length,cache){
 const seed=events[0];
 const resume=cache&&cache.events===events&&cache.end<=end&&cache.seed===seed;
 const ranges=resume?cache.ranges:Array.from(seed.add.matchAll(/\[\[답변\]\]/g),m=>({at:m.index,size:answerToken.length,empty:true}));
 for(let i=resume?Math.max(1,cache.end):1;i<end;i++){
  const e=events[i];
  if(e.kind==='피드백 반영 완료'&&e.add===''&&e.del===0&&e.at===0)continue;
  const r=ranges[e.slot];
  if(!Number.isInteger(e.slot)||!r||!Number.isInteger(e.at)||!Number.isInteger(e.del)||e.del<0||typeof e.add!=='string'||e.at<r.at||e.at+e.del>r.at+r.size||e.note)throw Error('답변 칸만 수정할 수 있습니다.');
  if((r.empty||e.blank)&&(e.at!==r.at||e.del!==r.size))throw Error('답변 범위를 확인하세요.');
  if(e.blank&&e.add!==answerToken)throw Error('답변 표시를 확인하세요.');
  const delta=e.add.length-e.del;
  r.size+=delta;r.empty=!!e.blank;
  if(r.size<1||r.size>20000)throw Error('답변 길이를 확인하세요.');
  for(let j=e.slot+1;j<ranges.length;j++)ranges[j].at+=delta;
 }
 if(cache)Object.assign(cache,{events,end,seed,ranges});
 return ranges;
}
function sheetAnswers(events,text){
 return sheetState(events).map(r=>r.empty?'':text.slice(r.at,r.at+r.size));
}
function validSheetWrite(previous,raw){
 try{
  const edits=JSON.parse(raw);
  if(!previous)return !edits[0]?.sheet;
  const old=JSON.parse(previous);
  if(edits.length<old.length||old.some((e,i)=>JSON.stringify(e)!==JSON.stringify(edits[i])))return false;
  sheetState(edits);
  return true;
 }catch{return false}
}
module.exports={validSheet,validSheetWrite,sheetAnswers};
