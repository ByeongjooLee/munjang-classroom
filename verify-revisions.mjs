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
