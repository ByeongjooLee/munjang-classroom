// A shared copy must not expose deleted figures retained for undo and replay.
function visibleLayout(layout,text){
 if(!layout?.[2]?.media)return layout;
 const keys=new Set(text.match(/【(?:그림|표) \d+】/g)||[]);
 const media=Object.fromEntries(Object.entries(layout[2].media).filter(([key])=>keys.has(key)));
 return [layout[0],layout[1],{...layout[2],media},...layout.slice(3)];
}
function peerItems(review){
 if(!review)return [];
 if(Array.isArray(review.items))return review.items.map(v=>({...v}));
 try{const data=JSON.parse(review.feedback);if(data?.format==='munjang-peer-items-v1'&&Array.isArray(data.items))return data.items;}catch{}
 return review.feedback||review.quote?[{id:'legacy-1',quote:review.quote||'',feedback:review.feedback||''}]:[];
}
function packPeerItems(x,text,previous){
 const deny=(status,message)=>{throw Object.assign(Error(message),{status})};
 if(x.items===undefined&&peerItems(previous).length>1)deny(409,'여러 코멘트가 저장되어 있습니다. 화면을 새로고침한 뒤 수정하세요.');
 const source=x.items===undefined?[{id:'legacy-1',quote:x.quote||'',feedback:x.feedback}]:x.items;
 if(!Array.isArray(source)||source.length<1||source.length>30)deny(400,'코멘트는 1~30개까지 저장할 수 있습니다.');
 const items=source.map((v,i)=>{if(!v||typeof v.quote!=='string'||typeof v.feedback!=='string')deny(400,'구절과 코멘트를 확인하세요.');const quote=v.quote.trim(),feedback=v.feedback.trim(),id=v.id||'comment-'+(i+1);if(typeof id!=='string'||id.length>80||!id||quote.length>1000||!feedback||feedback.length>4000||(quote&&!text.includes(quote)))deny(400,'본문 구절은 1,000자, 코멘트는 1~4,000자로 작성하세요.');const item={id,quote,feedback};if(v.start!==undefined||v.end!==undefined){if(!Number.isInteger(v.start)||!Number.isInteger(v.end)||v.start<0||v.end<=v.start||v.end>text.length||text.slice(v.start,v.end)!==quote)deny(400,'선택한 구절 위치를 다시 확인하세요.');item.start=v.start;item.end=v.end;}return item;});
 if(new Set(items.map(v=>v.id)).size!==items.length||items.reduce((n,v)=>n+v.feedback.length+v.quote.length,0)>40000)deny(400,'코멘트가 중복되었거나 전체 40,000자를 넘었습니다.');
 return {items,quote:items[0].quote,feedback:x.items===undefined?items[0].feedback:JSON.stringify({format:'munjang-peer-items-v1',items})};
}
const directPeerSchema=[
 'CREATE TABLE IF NOT EXISTS direct_peer_seen(request TEXT NOT NULL,student TEXT NOT NULL,version INTEGER NOT NULL,PRIMARY KEY(request,student))',
 'CREATE TABLE IF NOT EXISTS direct_peer_requests(id TEXT PRIMARY KEY,room TEXT NOT NULL,owner TEXT NOT NULL,reviewer TEXT NOT NULL,paper TEXT NOT NULL,revision INTEGER NOT NULL,layout_rev INTEGER NOT NULL,title TEXT NOT NULL,snapshot TEXT NOT NULL,created INTEGER NOT NULL,canceled INTEGER NOT NULL DEFAULT 0,completed INTEGER NOT NULL DEFAULT 0,quote TEXT NOT NULL DEFAULT \'\',feedback TEXT NOT NULL DEFAULT \'\',rev INTEGER NOT NULL DEFAULT 0)',
 'CREATE INDEX IF NOT EXISTS direct_peer_inbox ON direct_peer_requests(room,reviewer,canceled)',
 'CREATE INDEX IF NOT EXISTS direct_peer_outbox ON direct_peer_requests(room,owner,canceled)',
 'CREATE INDEX IF NOT EXISTS direct_peer_room ON direct_peer_requests(room,owner,reviewer)',
 'CREATE UNIQUE INDEX IF NOT EXISTS direct_peer_version ON direct_peer_requests(paper,reviewer,revision,layout_rev) WHERE canceled=0'
];
async function directPeerApi(x,s,db){
 const deny=(status,message)=>{throw Object.assign(Error(message),{status})};
 const str=(v,n)=>{if(typeof v!=='string'||!v.trim()||v.length>n)deny(400,'입력 내용을 확인하세요.');return v.trim()};
 const base='SELECT r.*,o.name AS ownerName,v.name AS reviewerName FROM direct_peer_requests r JOIN members o ON o.id=r.owner JOIN members v ON v.id=r.reviewer WHERE r.room=?';
 if(x.action==='directNotifications'){
  if(s.admin)return {items:[]};
  return {items:await db.all("SELECT r.id,CASE WHEN r.reviewer=? THEN 'request' ELSE 'completed' END AS kind,CASE WHEN r.reviewer=? THEN 0 ELSE r.rev END AS version FROM direct_peer_requests r LEFT JOIN direct_peer_seen n ON n.request=r.id AND n.student=? WHERE r.room=? AND r.canceled=0 AND ((r.reviewer=? AND n.version IS NULL) OR (r.owner=? AND r.completed>0 AND COALESCE(n.version,-1)<r.rev)) ORDER BY r.created DESC,r.id",s.id,s.id,s.id,s.room,s.id,s.id)};
 }
 if(x.action==='directList'){
  const requests=await db.all('SELECT r.id,r.owner,r.reviewer,r.paper,r.title,r.created,r.canceled,r.completed,r.rev,COALESCE((SELECT version FROM direct_peer_seen WHERE request=r.id AND student=?),-1) AS seen,o.name AS ownerName,v.name AS reviewerName FROM direct_peer_requests r JOIN members o ON o.id=r.owner JOIN members v ON v.id=r.reviewer WHERE r.room=? AND (? OR r.owner=? OR r.reviewer=?) ORDER BY r.created DESC,r.id',s.id,s.room,+s.admin,s.id,s.id);
  return {requests,members:await db.all('SELECT id,name FROM members WHERE room=? AND id<>? ORDER BY name,id',s.room,s.id)};
 }
 if(x.action==='directSend'){
  if(s.admin)deny(403,'학생 계정에서 첨삭을 요청하세요.');
  const id=str(x.requestId,80),paper=str(x.paper,160),reviewer=str(x.reviewer,80);
  if(reviewer===s.id||!await db.get('SELECT 1 FROM members WHERE id=? AND room=?',reviewer,s.room))deny(400,'같은 강의실의 다른 학생을 선택하세요.');
  if(!await db.get('SELECT 1 FROM manuscripts WHERE id=? AND owner=? AND room=?',paper,s.id,s.room))deny(403,'내 원고만 보낼 수 있습니다.');
  if(await db.get('SELECT 1 FROM manuscript_trash WHERE paper=?',paper))deny(410,'휴지통 원고는 먼저 복원하세요.');
  if(!Number.isSafeInteger(x.revision)||!Number.isSafeInteger(x.layoutRev))deny(400,'원고 저장 상태를 확인하세요.');
  const matches=r=>r&&r.owner===s.id&&r.room===s.room&&r.paper===paper&&r.reviewer===reviewer&&r.revision===x.revision&&r.layout_rev===x.layoutRev;
  const previous=await db.get('SELECT * FROM direct_peer_requests WHERE id=?',id);
  if(previous){if(!matches(previous))deny(409,'요청이 달라졌습니다. 다시 시도하세요.');return {id:previous.id};}
  const doc=await db.get("SELECT data,rev FROM docs WHERE id=? AND kind='edits'",paper),layoutDoc=await db.get("SELECT data,rev FROM docs WHERE id=? AND kind='layout'",paper);
  if(!doc||doc.rev!==x.revision||(layoutDoc?.rev||0)!==x.layoutRev)deny(409,'최신 원고 저장을 확인한 뒤 다시 보내세요.');
  const edits=JSON.parse(doc.data),notes={};let text='';for(const e of edits){text=text.slice(0,e.at)+e.add+text.slice(e.at+e.del);if(e.note)notes[e.note.id]=e.note.text;}
  if(!text.trim())deny(400,'빈 원고는 보낼 수 없습니다.');
  const layout=JSON.parse(layoutDoc?.data||'[]'),title=String(layout[2]?.title||'제목 없는 글').slice(0,200);
  const snapshot=JSON.stringify({text,notes,layout:visibleLayout(layout,text),revision:doc.rev,step:edits.length});
  await db.run('INSERT OR IGNORE INTO direct_peer_requests(id,room,owner,reviewer,paper,revision,layout_rev,title,snapshot,created) VALUES(?,?,?,?,?,?,?,?,?,?)',id,s.room,s.id,reviewer,paper,x.revision,x.layoutRev,title,snapshot,Date.now());
  const saved=await db.get('SELECT * FROM direct_peer_requests WHERE id=? OR (paper=? AND reviewer=? AND revision=? AND layout_rev=? AND canceled=0) ORDER BY created LIMIT 1',id,paper,reviewer,x.revision,x.layoutRev);
  if(!matches(saved))deny(409,'요청을 확인하고 다시 시도하세요.');return {id:saved.id};
 }
 const row=await db.get(base+' AND r.id=? AND (? OR r.owner=? OR r.reviewer=?)',s.room,str(x.id,80),+s.admin,s.id,s.id);
 if(!row)deny(404,'첨삭 요청을 찾을 수 없습니다.');
 if(x.action==='directCancel'){
  if(s.admin||row.owner!==s.id)deny(403,'보낸 학생만 요청을 취소할 수 있습니다.');
  const result=await db.run('UPDATE direct_peer_requests SET canceled=? WHERE id=? AND completed=0 AND canceled=0',Date.now(),row.id);
  if(!(result.meta?.changes??result.changes)&&!row.canceled)deny(409,'이미 완료된 요청은 취소할 수 없습니다.');return {ok:true};
 }
 if(row.canceled&&row.owner!==s.id&&!s.admin)deny(410,'작성자가 첨삭 요청을 취소했습니다.');
 if(x.action==='directSeen'){
  if(s.admin)deny(403,'학생 알림만 읽음 처리할 수 있습니다.');
  const version=row.reviewer===s.id?0:row.rev;
  if(!Number.isSafeInteger(x.version)||x.version<0||x.version>version||(row.owner===s.id&&!row.completed))deny(400,'확인한 알림 버전을 확인하세요.');
  await db.run('INSERT INTO direct_peer_seen(request,student,version) VALUES(?,?,?) ON CONFLICT(request,student) DO UPDATE SET version=MAX(version,excluded.version)',row.id,s.id,x.version);return {ok:true};
 }
 if(x.action==='directRead')return {...row,items:peerItems(row),snapshot:JSON.parse(row.snapshot)};
 if(x.action!=='directSave')deny(400,'첨삭 요청을 확인하세요.');
 if(s.admin||row.reviewer!==s.id)deny(403,'지정된 동료만 첨삭을 작성할 수 있습니다.');
 const {feedback,quote}=packPeerItems(x,JSON.parse(row.snapshot).text,row);
 if(!Number.isSafeInteger(x.rev)||x.rev<0)deny(400,'첨삭 상태를 새로고침하세요.');
 const result=await db.run('UPDATE direct_peer_requests SET quote=?,feedback=?,completed=?,rev=rev+1 WHERE id=? AND rev=? AND canceled=0',quote,feedback,Date.now(),row.id,x.rev);
 if(!(result.meta?.changes??result.changes))deny(409,'첨삭이 변경되었거나 요청이 취소되었습니다. 다시 열어 주세요.');return {rev:x.rev+1};
}
module.exports={directPeerSchema,directPeerApi,peerItems,packPeerItems,visibleLayout};
