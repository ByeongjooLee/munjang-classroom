import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({URL});
vm.runInContext(fs.readFileSync('source/request-json.js','utf8'),context);
for(const body of ['<!DOCTYPE html><html>error</html>','null','broken']){
 await assert.rejects(context.readApiResponse(new Response(body)),e=>e.code===502&&!e.message.includes('Unexpected token'));
}
await assert.rejects(context.readApiResponse(new Response('<html>error</html>',{status:503})),e=>e.code===503);
await assert.rejects(context.readApiResponse(new Response('{"error":"다시 입장하세요"}',{status:401})),e=>e.code===401&&e.message==='다시 입장하세요');
assert.equal((await context.readApiResponse(new Response('{"ok":true}'))).ok,true);
assert.equal((await context.readApiResponse(new Response('[{"text":"feedback"}]')))[0].text,'feedback');
console.log('PASS: HTML/malformed response handling and preserved JSON API errors');
