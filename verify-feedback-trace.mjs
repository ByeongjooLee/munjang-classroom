import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync('source/feedback-trace.js','utf8'),ctx);
function check(text,quote,edits,extra={}){
 const source={quote,key:['direct'],step:1,start:text.lastIndexOf(quote),...extra};
 const events=[{at:0,del:0,add:text},...edits.map(([at,del,add,time])=>({at,del,add,time}))];
 return ctx.trackFeedback(events,[source]).get(source);
}
const orig='가나다 가나다';
assert.equal(check(orig,'가나다',[[0,3,'라'],[0,0,'😀'],[4,3,'바']]).current,'바');
assert.equal(check(orig,'가나다',[[0,3,'라']]).state,'동일');
assert.equal(check(orig,'가나다',[[4,3,'']]).state,'삭제');
assert.equal(check(orig,'가나다',[[4,3,''],[4,0,'수'],[5,0,'정']]).current,'수정');
assert.equal(check(orig,'가나다',[[5,1,'나']]).state,'원문 복귀');
assert.equal(check(orig,'가나다',[],{start:undefined}).state,'위치 확인 필요');
assert.equal(check(orig,'가나다',[[4,3,'새 글',5]],{completed:10}).prior,1);
assert.equal(check('a😀b','😀',[[1,2,'😊']]).current,'😊');
assert.equal(check('끝','',[[1,0,'!']],{point:true}).current,'!');
assert.equal(check('원고','',[]).state,'전체 의견');
assert.equal(check('첫 문장','첫',[[0,1,'다른']],{step:undefined}).estimated,true);
assert.equal(check('첫 문장','문장',[[0,4,'전문 교체']]).wide,true);
console.log('PASS automatic feedback trace: repeated text, offsets, replacement, deletion, retyping, restored text, legacy, completion timing, point and emoji');
