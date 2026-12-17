const {visibleLayout}=require('./direct-peer-api.cjs');
const {validSheetWrite}=require('./sheet.cjs');
const {selectStateDocs,validProofDocument}=require('./state-documents.cjs');
const http=require('node:http'), fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const dir=process.env.STUDIO_DATA||path.join(os.homedir(),'.munjang-classroom');fs.mkdirSync(dir,{recursive:true});
const db=new DatabaseSync(path.join(dir,'rooms.sqlite'));db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,title TEXT,secret TEXT);
CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY,room TEXT,name TEXT,secret TEXT);
CREATE INDEX IF NOT EXISTS members_name ON members(room,name);
CREATE TABLE IF NOT EXISTS docs(id TEXT,kind TEXT,data TEXT,rev INTEGER,PRIMARY KEY(id,kind));`);
db.exec(`CREATE TABLE IF NOT EXISTS feedback_templates(id TEXT PRIMARY KEY,room TEXT NOT NULL,text TEXT NOT NULL,UNIQUE(room,text));CREATE TABLE IF NOT EXISTS shares(id TEXT PRIMARY KEY,enabled INTEGER);CREATE TABLE IF NOT EXISTS peerfeedback(author TEXT,target TEXT,quote TEXT,text TEXT);CREATE TABLE IF NOT EXISTS quizzes(id TEXT PRIMARY KEY,room TEXT,prompt TEXT);CREATE TABLE IF NOT EXISTS answers(quiz TEXT,student TEXT,text TEXT,mask TEXT,PRIMARY KEY(quiz,student));`);
db.exec("CREATE TABLE IF NOT EXISTS papers(id TEXT PRIMARY KEY,owner TEXT,title TEXT); CREATE VIEW IF NOT EXISTS manuscripts AS SELECT id,id AS owner,room,name || ' · 첫 원고' AS name FROM members UNION ALL SELECT p.id,m.id,m.room,m.name || ' · ' || p.title FROM papers p JOIN members m ON p.owner=m.id;");
const {assignmentSchema,assignmentApi,packSharedAnchor,unpackSharedAnchor}=require('./assignment-api.cjs');
for(const sql of assignmentSchema)db.exec(sql);
const courseDb={batch:async items=>{db.exec('BEGIN IMMEDIATE');try{const results=items.map(([q,...p])=>db.prepare(q).run(...p));db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}},get:async(q,...p)=>db.prepare(q).get(...p),all:async(q,...p)=>db.prepare(q).all(...p),run:async(q,...p)=>db.prepare(q).run(...p)};
const {accountSchema,accountApi}=require('./account-api.cjs');for(const sql of accountSchema)db.exec(sql);
const sessions=new Map(), attempts=new Map(), files={'/':'index.html','/editor':'editor.html'};
function fail(status,message){throw Object.assign(Error(message),{status})}
function hash(value,salt=crypto.randomBytes(16).toString('hex')){return salt+':'+crypto.scryptSync(value,salt,32).toString('hex')}
function matches(value,stored){return crypto.timingSafeEqual(Buffer.from(hash(value,stored.split(':')[0])),Buffer.from(stored))}
function field(value,max=80){if(typeof value!=='string'||!value.trim()||value.length>max)fail(400,'입력값을 확인하세요.');return value.trim()}
async function state(s,after,known=[]){const members=s.admin?db.prepare('SELECT id,name,owner,COALESCE((SELECT deleted FROM manuscript_trash WHERE paper=manuscripts.id),0) AS trashed FROM manuscripts WHERE room=? ORDER BY name,id').all(s.room):db.prepare('SELECT id,name,owner,COALESCE((SELECT deleted FROM manuscript_trash WHERE paper=manuscripts.id),0) AS trashed FROM manuscripts WHERE owner=?').all(s.id);
if(!Array.isArray(known)||known.length>2000||known.some(v=>!Array.isArray(v)||v.length!==3||typeof v[0]!=='string'||typeof v[1]!=='string'||!Number.isSafeInteger(v[2])))fail(400,'원고 갱신 정보를 확인하세요.');
const paged=after!==null;if(paged&&(!Number.isSafeInteger(+after)||+after<0))fail(400,'불러오기 위치를 확인하세요.');
const docs=await selectStateDocs(s,courseDb,after,known);return {...s,expires:undefined,members,next:paged&&docs.length===4?docs.at(-1).cursor:null,docs:docs.map(({cursor,...d})=>({...d,data:JSON.parse(d.data)}))}}
const server=http.createServer(async(req,res)=>{function send(n,obj){res.writeHead(n,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
try{const url=req.url.split('?')[0];if(req.method==='GET'&&Object.hasOwn(files,url)){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(fs.readFileSync(path.join(__dirname,files[url])));return}
const token=(req.headers.authorization||'').replace(/^Bearer /,''),session=sessions.get(token);
if(req.method==='GET'&&url==='/api/state'){if(!session||session.expires<Date.now())fail(401,'다시 입장하세요.');return send(200,await state(session,new URL(req.url,'http://localhost').searchParams.get('after')))}
if(req.method!=='POST'||req.headers['content-type']!=='application/json')fail(404,'요청을 확인하세요.');
let chunks=[],size=0;for await(const buf of req){size+=buf.length;if(size>8e6)fail(413,'원고 저장 한도를 넘었습니다.');chunks.push(buf)}const x=JSON.parse(Buffer.concat(chunks).toString());
if(url==='/api/state'){if(!session||session.expires<Date.now())fail(401,'다시 입장하세요.');return send(200,await state(session,x.after===undefined?null:String(x.after),x.known));}
if(url==='/api/accounts'){
 const ip='recovery:'+req.socket.remoteAddress,t=Date.now();let a=attempts.get(ip)||{count:0,until:0};if(a.until<t)a={count:0,until:t+60000};if(++a.count>30)fail(429,'잠시 후 다시 시도하세요.');attempts.set(ip,a);
 return send(200,await accountApi(x,session,courseDb,{hash,client:req.socket.remoteAddress,digest:v=>crypto.createHash('sha256').update(v).digest('hex'),random:()=>String(crypto.randomInt(10000)).padStart(4,'0'),revoke:async id=>{for(const [key,s] of sessions)if(s.id===id)sessions.delete(key)}}));
}
if(url==='/api/login'){const ip=req.socket.remoteAddress,t=Date.now();let a=attempts.get(ip)||{count:0,until:0};if(a.until<t)a={count:0,until:t+60000};if(++a.count>180)fail(429,'잠시 후 다시 시도하세요.');attempts.set(ip,a);
const action=x.action;let room,id='',admin=false,title;const pass=field(x.pass,160);
if(action==='create'){title=field(x.title).normalize('NFC');if(pass.length<4)fail(400,'관리자 비밀번호를 4자 이상 입력하세요.');room=title;if(db.prepare('SELECT 1 FROM rooms WHERE title=? COLLATE NOCASE OR code=? COLLATE NOCASE').get(room,room))fail(409,'이미 사용하는 강의실 이름입니다. 분반이나 학기를 덧붙여 주세요.');db.prepare('INSERT INTO rooms VALUES(?,?,?)').run(room,title,hash(pass));admin=true}
else{const entry=field(x.room).normalize('NFC');let r=db.prepare('SELECT * FROM rooms WHERE code=? COLLATE NOCASE').get(entry);if(!r){const rows=db.prepare('SELECT * FROM rooms WHERE title=? COLLATE NOCASE').all(entry);if(rows.length>1)fail(409,'같은 이름의 기존 강의실이 여러 개입니다. 기존 방번호로 접속하세요.');r=rows[0]}if(!r)fail(404,'방번호를 확인하세요.');room=r.code;title=r.title;if(action==='admin'){if(!matches(pass,r.secret))fail(403,'관리자 비밀번호를 확인하세요.');admin=true}else if(action==='student'){const name=field(x.name);let member=db.prepare('SELECT * FROM members WHERE room=? AND name=?').get(room,name);if(member&&!matches(pass,member.secret))fail(403,'이름과 교번을 확인하세요.');id=member?.id||crypto.randomUUID().replaceAll('-','');if(!member)db.prepare('INSERT INTO members VALUES(?,?,?,?)').run(id,room,name,hash(pass))}else fail(400,'입장 방법을 확인하세요.')}
const key=crypto.randomBytes(32).toString('hex');sessions.set(key,{id,room,title,admin,expires:t+12*3600000});return send(200,{token:key})}
if(!session||session.expires<Date.now())fail(401,'다시 입장하세요.');
if(url==='/api/logout'){sessions.delete(token);return send(200,{})}
if(url==='/api/course')return send(200,await assignmentApi(x,session,courseDb));
const room=session.room,uid=session.id;const paper=x.paper||uid;if(!session.admin && x.paper && !db.prepare('SELECT 1 FROM manuscripts WHERE id=? AND owner=?').get(paper,uid))fail(403,'내 원고를 선택하세요.');
if(url==='/api/paper'&&!session.admin){const title=field(x.title),id=crypto.randomUUID();db.prepare('INSERT INTO papers VALUES(?,?,?)').run(id,uid,title);return send(200,{id})}
if(url==='/api/feedbackbank'){
 if(!session.admin)fail(403,'교수자 전용입니다.');
 if(x.action==='add')db.prepare("INSERT OR IGNORE INTO feedback_templates(id,room,text) VALUES(?,?,?)").run(crypto.randomUUID(),room,field(x.text,2000));
 else if(x.action==='remove')db.prepare("DELETE FROM feedback_templates WHERE room=? AND id=?").run(room,field(x.id));
 else if(x.action)fail(400,'요청을 확인하세요.');
 return send(200,db.prepare("SELECT id,text FROM feedback_templates WHERE room=? ORDER BY rowid").all(room));
}
if(url==='/api/activities'){const peers=db.prepare('SELECT m.id,m.name FROM manuscripts m JOIN shares s ON s.id=m.id WHERE m.room=? AND s.enabled=1 AND NOT EXISTS(SELECT 1 FROM manuscript_trash t WHERE t.paper=m.id) AND m.owner<>?').all(room,uid);
const comments=db.prepare('SELECT f.quote,f.text,m.name FROM peerfeedback f JOIN members m ON m.id=f.author WHERE f.target=? ORDER BY f.rowid').all(paper);
const quizzes=db.prepare('SELECT id,prompt FROM quizzes WHERE room=? ORDER BY rowid').all(room);
const answers=session.admin?db.prepare('SELECT a.*,m.name FROM answers a JOIN quizzes q ON a.quiz=q.id JOIN members m ON a.student=m.id WHERE q.room=?').all(room):db.prepare('SELECT * FROM answers WHERE student=?').all(uid);
return send(200,{shared:!!db.prepare('SELECT enabled FROM shares WHERE id=?').get(paper)?.enabled,peers,comments:comments.map(unpackSharedAnchor),quizzes,answers})}
if(url==='/api/share'&&!session.admin){db.prepare('INSERT OR REPLACE INTO shares VALUES(?,?)').run(paper,+!!x.enabled);return send(200,{})}
if(url==='/api/peer'||url==='/api/peerfeedback'){const target=db.prepare('SELECT m.name FROM manuscripts m JOIN shares s ON s.id=m.id WHERE m.room=? AND m.id=? AND s.enabled=1 AND NOT EXISTS(SELECT 1 FROM manuscript_trash t WHERE t.paper=m.id) AND m.owner<>?').get(room,x.target,uid);if(!target||session.admin)fail(403,'공유된 동료 원고를 선택하세요.');
if(url==='/api/peer'){let text='',step=0;for(const e of JSON.parse(db.prepare("SELECT data FROM docs WHERE id=? AND kind='edits'").get(x.target)?.data||'[]')){step++;text=text.slice(0,e.at)+e.add+text.slice(e.at+e.del)}const media=/【(?:그림|표) \d+】/.test(text)?visibleLayout(JSON.parse(db.prepare("SELECT data FROM docs WHERE id=? AND kind='layout'").get(x.target)?.data||'[]'),text)[2]?.media:null;return send(200,{text,step,name:target.name,layout:media?[null,null,{media}]:undefined})}
db.prepare('INSERT INTO peerfeedback VALUES(?,?,?,?)').run(uid,x.target,packSharedAnchor(x),field(x.text,3000));return send(200,{})}
if(url==='/api/quiz'&&session.admin){db.prepare('INSERT INTO quizzes VALUES(?,?,?)').run(crypto.randomUUID(),room,field(x.prompt,4000));return send(200,{})}
if(url==='/api/answer'&&!session.admin){if(!db.prepare('SELECT id FROM quizzes WHERE id=? AND room=?').get(x.quiz,room))fail(403,'이 강의실의 문제가 아닙니다.');if(typeof x.text!=='string'||x.text.length>20000||typeof x.mask!=='string'||x.mask.length!==x.text.length||/[^01]/.test(x.mask))fail(400,'답안을 확인하세요.');db.prepare('INSERT OR REPLACE INTO answers VALUES(?,?,?,?)').run(x.quiz,uid,x.text,x.mask);return send(200,{})}
if(url!=='/api/write')fail(404,'없는 요청입니다.');const m=db.prepare('SELECT room,owner FROM manuscripts WHERE id=?').get(x.id);
if(!m||m.room!==session.room||(session.admin?!['comments','correction'].includes(x.kind):m.owner!==session.id||!['edits','layout','proof','responses'].includes(x.kind)))fail(403,'저장 권한이 없습니다.');
if(db.prepare('SELECT 1 FROM manuscript_trash WHERE paper=?').get(x.id))fail(410,'휴지통에 있는 원고입니다. 복원한 뒤 작성하세요.');
if(x.kind==='layout'){
 const query='SELECT 1 FROM assignment_papers p JOIN assignment_forms f ON f.assignment=p.assignment WHERE p.paper=?';
 if(db.prepare(query).get(x.id))fail(400,'교수자가 지정한 양식은 변경할 수 없습니다.');
}
const dataText=typeof x.dataJson==='string'?x.dataJson:JSON.stringify(x.data);if(['proof','responses'].includes(x.kind)&&!validProofDocument(dataText,x.kind))fail(400,'퇴고 기록을 확인하세요.');if(typeof x.dataJson==='string'){const v=db.prepare("SELECT json_valid(?) AS valid,CASE WHEN json_valid(?) THEN json_type(?) ELSE NULL END AS type").get(dataText,dataText,dataText);if(!v.valid||v.type!=='array')fail(400,'잘못된 원고입니다.');}else if(!Array.isArray(x.data))fail(400,'잘못된 원고입니다.');const previous=db.prepare('SELECT rev,data=? AS same,CASE WHEN kind=\'edits\' AND json_type(data,\'$[0].sheet\')=\'array\' THEN data END AS lockedSheet FROM docs WHERE id=? AND kind=?').get(dataText,x.id,x.kind);if(x.kind==='edits'&&(previous?.lockedSheet||dataText.includes('"sheet"'))&&!validSheetWrite(previous?.lockedSheet,dataText))fail(400,'양식은 변경할 수 없습니다. 답변 칸에 입력하세요.');let rev=previous?.rev||0;if(previous?.same&&(x.rev===rev||x.rev+1===rev))return send(200,{rev});if(rev!==x.rev)fail(409,'다른 창에서 먼저 수정했습니다. 이 창의 글을 복사한 뒤 다시 입장하세요.');db.prepare('INSERT OR REPLACE INTO docs VALUES(?,?,?,?)').run(x.id,x.kind,dataText,++rev);send(200,{rev})
}catch(e){send(e.status||400,{error:e.status?e.message:'요청을 처리할 수 없습니다.'})}});
server.listen(Number(process.env.PORT||3817),process.env.HOST||'127.0.0.1',()=>console.log('문장실 http://'+server.address().address+':'+server.address().port));
