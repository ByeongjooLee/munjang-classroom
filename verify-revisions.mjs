import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const code=fs.readFileSync('source/revision-tools.js','utf8').split('let comparisonEvents=')[0];
const ctx=vm.createContext({});vm.runInContext(code,ctx);
const edits=[{at:0,del:0,add:'초고 😀\n둘째 문단'},{at:0,del:2,add:'수정본'},{at:4,del:2,add:''}];
assert.equal(ctx.revisionText(edits,0),'');
assert.equal(ctx.revisionText(edits,1),'초고 😀\n둘째 문단');
assert.equal(ctx.revisionText(edits,2),'수정본 😀\n둘째 문단');
assert.equal(ctx.revisionText(edits,3),'수정본 \n둘째 문단');
for(const [a,b] of [['',''],['','가'],['나',''],['가😀다','가😃다'],['한글\n문장','한글\n고친 문장'],['abcXYZdef','abc123def'],['<script>','<b>']]){
 const d=ctx.revisionRegion(a,b);
 assert.equal(d.prefix+d.removed+d.suffix,a);
 assert.equal(d.prefix+d.added+d.suffix,b);
}
const html=fs.readFileSync('source/editor.html','utf8');
for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script);
assert.ok(html.includes(fs.readFileSync('source/revision-tools.js','utf8')));
console.log('PASS: historical reconstruction, empty/reversed changes, Korean, emoji, multiline, editor syntax');

const sample='😀  오늘 오늘 읽은 글〔1〕과 책〔2〕. '+ '가'.repeat(80);
const findings=ctx.proofIssues(sample,{1:'출처'});
assert.deepEqual(Array.from(findings,v=>v.quote),['  ','오늘 오늘','〔2〕','가'.repeat(80)]);
for(const v of findings)assert.equal(sample.slice(v.start,v.start+v.quote.length),v.quote);
const node=tag=>({tag,children:[],replaceChildren(){this.children=[]},append(v){this.children.push(v)},get textContent(){return this.children.map(v=>v.textContent).join('')},set textContent(value){this.children=[{textContent:value}]}});
ctx.document={createElement:node,createTextNode:textContent=>({textContent})};
const left=node('pre'),right=node('pre');
ctx.renderRevisionRuns('아침에 학교에 갔다.','저녁에 학교에 왔다.',left,right);
assert.equal(left.textContent,'아침에 학교에 갔다.');
assert.equal(right.textContent,'저녁에 학교에 왔다.');
for(const [side,tag] of [[left,'del'],[right,'ins']]){
 const marks=side.children.filter(v=>v.tag===tag);
 assert.equal(marks.length,2);
 assert.ok(marks.every(v=>!v.textContent.includes('학교에')));
}
assert.ok(ctx.revisionRuns('a '.repeat(1000),'b '.repeat(1000)).coarse);
console.log('PASS: revision markup, separated edits, bounded comparison, proofing offsets and footnotes');
