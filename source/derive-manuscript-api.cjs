const deriveSchema=[
 'CREATE TABLE IF NOT EXISTS manuscript_origins(paper TEXT PRIMARY KEY,source TEXT NOT NULL,owner TEXT NOT NULL,revision INTEGER NOT NULL,layout_rev INTEGER NOT NULL,created INTEGER NOT NULL)'
];
async function deriveManuscript(x,s,db){
 const deny=(status,message)=>{throw Object.assign(Error(message),{status})};
 if(s.admin)deny(403,'학생 계정에서 내 원고를 이어 쓰세요.');
 if(typeof x.source!=='string'||x.source.length>160||typeof x.title!=='string'||!x.title.trim()||x.title.trim().length>200||typeof x.requestId!=='string'||!/^[-a-zA-Z0-9_]{8,80}$/.test(x.requestId)||!Number.isSafeInteger(x.revision)||x.revision<1||!Number.isSafeInteger(x.layoutRev)||x.layoutRev<0)deny(400,'원고 제목과 저장 상태를 확인하세요.');
 const paper='derived-'+x.requestId,title=x.title.trim();
 const previous=await db.get('SELECT o.*,p.title FROM manuscript_origins o JOIN papers p ON p.id=o.paper WHERE o.paper=?',paper);
 if(previous){if(previous.owner!==s.id||previous.source!==x.source||previous.revision!==x.revision||previous.layout_rev!==x.layoutRev||previous.title!==title)deny(409,'다른 요청에 사용된 번호입니다. 다시 시도하세요.');return {paper};}
 if(!await db.get('SELECT 1 FROM manuscripts WHERE id=? AND owner=? AND room=?',x.source,s.id,s.room))deny(403,'내 원고만 이어 쓸 수 있습니다.');
 if(await db.get('SELECT 1 FROM manuscript_trash WHERE paper=?',x.source))deny(410,'원고를 휴지통에서 먼저 복원하세요.');
 const now=Date.now(),marker=JSON.stringify({at:0,del:0,add:'',kind:'이전 원고에서 시작',time:now,source:x.source});
 // Guard and copies run in a single transaction; no blank or half-created paper can escape.
 const guard='SELECT paper FROM manuscript_origins WHERE paper=? AND owner=? AND source=?';
 await db.batch([
  ['INSERT OR IGNORE INTO manuscript_origins SELECT ?,m.id,m.owner,?,?,? FROM manuscripts m JOIN docs d ON d.id=m.id AND d.kind=\'edits\' WHERE m.id=? AND m.owner=? AND m.room=? AND d.rev=? AND COALESCE((SELECT rev FROM docs WHERE id=m.id AND kind=\'layout\'),0)=? AND NOT EXISTS(SELECT 1 FROM manuscript_trash WHERE paper=m.id) AND NOT EXISTS(SELECT 1 FROM manuscripts WHERE id=?)',paper,x.revision,x.layoutRev,now,x.source,s.id,s.room,x.revision,x.layoutRev,paper],
  ['INSERT OR IGNORE INTO papers(id,owner,title) SELECT paper,owner,? FROM manuscript_origins WHERE paper=? AND owner=? AND source=?',title,paper,s.id,x.source],
  ["INSERT OR IGNORE INTO docs(id,kind,data,rev) SELECT ?, 'edits',json_insert(d.data,'$[#]',json(?)),1 FROM docs d WHERE d.id=? AND d.kind='edits' AND EXISTS("+guard+')',paper,marker,x.source,paper,s.id,x.source],
  ["INSERT OR IGNORE INTO docs(id,kind,data,rev) SELECT o.paper,'layout',json_array(COALESCE(json_extract(d.data,'$[0]'),'left'),COALESCE(json_extract(d.data,'$[1]'),18),json_set(COALESCE(json_extract(d.data,'$[2]'),'{}'),'$.title',?)),1 FROM manuscript_origins o LEFT JOIN docs d ON d.id=o.source AND d.kind='layout' WHERE o.paper=? AND o.owner=? AND o.source=?",title,paper,s.id,x.source]
 ]);
 const saved=await db.get('SELECT o.owner,o.source,o.revision,o.layout_rev,p.title FROM manuscript_origins o JOIN papers p ON p.id=o.paper WHERE o.paper=?',paper);
 if(!saved)deny(409,'원고가 다른 창에서 바뀌었습니다. 저장 상태를 확인한 뒤 다시 시도하세요.');
 if(saved.owner!==s.id||saved.source!==x.source||saved.revision!==x.revision||saved.layout_rev!==x.layoutRev||saved.title!==title)deny(409,'새 원고 요청을 다시 확인하세요.');
 return {paper};
}
module.exports={deriveSchema,deriveManuscript};
