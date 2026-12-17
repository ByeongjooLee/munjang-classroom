const {deriveSchema,deriveManuscript}=require('./derive-manuscript-api.cjs');
const {directPeerSchema,directPeerApi,peerItems,packPeerItems,visibleLayout}=require('./direct-peer-api.cjs');
const {validSheet,sheetAnswers}=require('./sheet.cjs');
const assignmentSchema = [
 'CREATE TABLE IF NOT EXISTS assignment_forms(assignment TEXT PRIMARY KEY,data TEXT NOT NULL)',
 'CREATE INDEX IF NOT EXISTS papers_owner ON papers(owner)',
 ...deriveSchema,
 ...directPeerSchema,
 'CREATE TABLE IF NOT EXISTS manuscript_trash(paper TEXT PRIMARY KEY,deleted INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS assignments(id TEXT PRIMARY KEY,room TEXT NOT NULL,title TEXT NOT NULL,prompt TEXT NOT NULL,min_chars INTEGER NOT NULL,max_chars INTEGER NOT NULL,due INTEGER,created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS assignment_templates(assignment TEXT PRIMARY KEY,body TEXT NOT NULL)',
 'CREATE INDEX IF NOT EXISTS assignments_room ON assignments(room)',
 'CREATE TABLE IF NOT EXISTS assignment_papers(assignment TEXT NOT NULL,owner TEXT NOT NULL,paper TEXT NOT NULL UNIQUE,PRIMARY KEY(assignment,owner))',
 'CREATE TABLE IF NOT EXISTS submissions(id TEXT PRIMARY KEY,assignment TEXT NOT NULL,owner TEXT NOT NULL,paper TEXT NOT NULL,kind TEXT NOT NULL,snapshot TEXT NOT NULL,created INTEGER NOT NULL,late INTEGER NOT NULL,reviewed INTEGER NOT NULL DEFAULT 0)',
 'CREATE INDEX IF NOT EXISTS submissions_assignment ON submissions(assignment,owner,created)',
 'CREATE TABLE IF NOT EXISTS peer_rounds(assignment TEXT PRIMARY KEY,plan TEXT NOT NULL,created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS course_peer_reviews(assignment TEXT NOT NULL,reviewer TEXT NOT NULL,submission TEXT NOT NULL,quote TEXT NOT NULL,feedback TEXT NOT NULL,completed INTEGER NOT NULL,PRIMARY KEY(assignment,reviewer,submission))',
 'CREATE TABLE IF NOT EXISTS assignment_rubrics(assignment TEXT PRIMARY KEY,criteria TEXT NOT NULL,rev INTEGER NOT NULL)'
];
const defaultCourseRubric=[
 {name:'내용',description:'주제와 중심 생각이 분명하며 구체적인 설명을 담았는가?'},
 {name:'구성',description:'문단의 역할이 분명하고 생각의 흐름이 자연스럽게 이어지는가?'},
 {name:'근거',description:'주장을 뒷받침하는 사례나 자료가 적절하며 출처를 밝혔는가?'},
 {name:'표현',description:'문장이 명확하고 어휘·맞춤법·문장 부호가 적절한가?'}
];
async function courseRubrics(s,db){
 const rows=await db.all('SELECT a.id,r.criteria,r.rev,p.plan FROM assignments a LEFT JOIN assignment_rubrics r ON r.assignment=a.id LEFT JOIN peer_rounds p ON p.assignment=a.id WHERE a.room=?',s.room);
 return rows.map(r=>({assignment:r.id,criteria:r.plan?(JSON.parse(r.plan).rubric||defaultCourseRubric):(r.criteria?JSON.parse(r.criteria):defaultCourseRubric),rev:r.rev||0,locked:!!r.plan}));
}
function makePeerPlan(members,submissions){
 const latest=new Map();for(const v of submissions)latest.set(v.owner,v);
 const writers=members.filter(m=>latest.has(m.id)).sort((a,b)=>a.id.localeCompare(b.id));
 const loads=new Map(writers.map(m=>[m.id,0])),tasks=[];
 function assign(m,targets){for(const target of targets){loads.set(target.id,loads.get(target.id)+1);tasks.push({reviewer:m.id,reviewerName:m.name,owner:target.id,ownerName:target.name,submission:latest.get(target.id).id,kind:latest.get(target.id).kind});}}
 writers.forEach((m,i)=>assign(m,Array.from({length:Math.min(2,writers.length-1)},(_,j)=>writers[(i+j+1)%writers.length])));
 for(const m of members.filter(m=>!latest.has(m.id)).sort((a,b)=>a.id.localeCompare(b.id)))assign(m,[...writers].sort((a,b)=>loads.get(a.id)-loads.get(b.id)||a.id.localeCompare(b.id)).slice(0,2));
 return {members:members.map(m=>({id:m.id,name:m.name})),tasks};
}
async function peerOverview(s,db){
 const rounds=await db.all('SELECT r.* FROM peer_rounds r JOIN assignments a ON a.id=r.assignment WHERE a.room=?',s.room);
 const reviews=await db.all('SELECT r.* FROM course_peer_reviews r JOIN assignments a ON a.id=r.assignment JOIN submissions v ON v.id=r.submission WHERE a.room=? AND (? OR r.reviewer=? OR v.owner=?)',s.room,+s.admin,s.id,s.id);
 const tasks=[],received=[],summary=[];
 for(const r of rounds){const plan=JSON.parse(r.plan);summary.push({assignment:r.assignment,created:r.created,members:s.admin?plan.members:plan.members.filter(m=>m.id===s.id)});
  for(const task of plan.tasks){const review=reviews.find(v=>v.assignment===r.assignment&&v.reviewer===task.reviewer&&v.submission===task.submission);
   if(s.admin||task.reviewer===s.id)tasks.push({...task,assignment:r.assignment,completed:review?.completed||0});
   if(review?.completed&&(s.admin||task.owner===s.id))received.push({...task,assignment:r.assignment,...review,items:peerItems(review)});
  }
 }
 return {rounds:summary,tasks,received};
}
function packSharedAnchor(x){
 const quote=String(x.quote||'').slice(0,500);
 if(!Number.isSafeInteger(x.start)||x.start<0||!Number.isSafeInteger(x.step)||x.step<0)return quote;
 return 'munjang-anchor-v1:'+JSON.stringify([x.step,x.start,Date.now(),quote]);
}
function unpackSharedAnchor(row){
 if(!row.quote?.startsWith('munjang-anchor-v1:'))return row;
 try{
  const [step,start,completed,quote]=JSON.parse(row.quote.slice('munjang-anchor-v1:'.length));
  if([step,start,completed].every(Number.isSafeInteger)&&typeof quote==='string')return {...row,step,start,completed,quote};
 }catch{}
 return row;
}
async function assignmentApi(x,s,db) {
 const deny=(status,message)=>{throw Object.assign(Error(message),{status})};
 const str=(v,n)=>{if(typeof v!=='string'||!v.trim()||v.length>n)deny(400,'입력 내용을 확인하세요.');return v.trim()};
 const action=x.action||'list';
 if(action==='reflectionSources'){
  const paper=str(x.paper,160);
  const owner=await db.get('SELECT owner FROM manuscripts WHERE id=? AND room=? AND (? OR owner=?)',paper,s.room,+s.admin,s.id);
  if(!owner)deny(403,'이 원고의 첨삭을 확인할 권한이 없습니다.');
  const direct=await db.all("SELECT r.id,r.quote,r.feedback,r.completed,m.name,json_extract(r.snapshot,'$.step') AS step FROM direct_peer_requests r JOIN members m ON m.id=r.reviewer WHERE r.paper=? AND r.owner=? AND r.room=? AND r.canceled=0 AND r.completed>0",paper,owner.owner,s.room);
  const assigned=await db.all("SELECT r.submission,r.reviewer,r.quote,r.feedback,r.completed,m.name,a.title,json_extract(v.snapshot,'$.step') AS step FROM submissions v JOIN assignments a ON a.id=v.assignment JOIN course_peer_reviews r ON r.submission=v.id AND r.assignment=a.id JOIN members m ON m.id=r.reviewer WHERE v.paper=? AND v.owner=? AND a.room=? AND r.completed>0",paper,owner.owner,s.room);
  const shared=await db.all('SELECT f.rowid AS id,f.quote,f.text,m.name FROM peerfeedback f JOIN members m ON m.id=f.author WHERE f.target=? AND m.room=?',paper,s.room);
  return {direct,assigned,shared:shared.map(unpackSharedAnchor)};
 }
 if(action==='deriveManuscript')return deriveManuscript(x,s,db);
 if(['directNotifications','directSeen','directList','directSend','directRead','directSave','directCancel'].includes(action))return directPeerApi(x,s,db);
 if(['trashList','trashMove','trashRestore'].includes(action)){
  if(action==='trashList')return {papers:await db.all('SELECT m.id,m.name,t.deleted FROM manuscript_trash t JOIN manuscripts m ON m.id=t.paper WHERE m.room=? AND (? OR m.owner=?) ORDER BY t.deleted DESC',s.room,+s.admin,s.id)};
  const paper=str(x.id,80);
  if(!await db.get('SELECT 1 FROM manuscripts WHERE id=? AND room=? AND (? OR owner=?)',paper,s.room,+s.admin,s.id))deny(403,'이 원고를 관리할 권한이 없습니다.');
  if(action==='trashMove')await db.run('INSERT INTO manuscript_trash(paper,deleted) VALUES(?,?) ON CONFLICT(paper) DO NOTHING',paper,Date.now());
  else await db.run('DELETE FROM manuscript_trash WHERE paper=?',paper);
  return {ok:true};
 }
 if(action==='rubricSet'){
  if(!s.admin)deny(403,'교수자 전용입니다.');
  const assignment=str(x.assignment,80);
  if(!await db.get('SELECT 1 FROM assignments WHERE id=? AND room=?',assignment,s.room))deny(404,'이 강의실의 과제가 아닙니다.');
  if(!Array.isArray(x.criteria)||x.criteria.length<1||x.criteria.length>8||!Number.isSafeInteger(x.rev)||x.rev<0)deny(400,'평가 기준은 1~8개로 작성하세요.');
  const criteria=x.criteria.map(c=>({name:str(c?.name,40),description:str(c?.description,1000)}));
  if(new Set(criteria.map(c=>c.name)).size!==criteria.length)deny(400,'기준 이름이 중복되지 않도록 작성하세요.');
  const saved=await db.run('INSERT INTO assignment_rubrics(assignment,criteria,rev) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM peer_rounds WHERE assignment=?) AND COALESCE((SELECT rev FROM assignment_rubrics WHERE assignment=?),0)=? ON CONFLICT(assignment) DO UPDATE SET criteria=excluded.criteria,rev=excluded.rev',assignment,JSON.stringify(criteria),x.rev+1,assignment,assignment,x.rev);
  if(!(saved.meta?.changes??saved.changes))deny(409,'기준표가 바뀌었거나 이미 동료 첨삭을 배정했습니다. 현황을 새로고침하세요.');
  return {rev:x.rev+1};
 }
 if(['peerAssign','peerRead','peerSave'].includes(action)){
  const assignment=str(x.assignment,80);
  if(!await db.get('SELECT 1 FROM assignments WHERE id=? AND room=?',assignment,s.room))deny(404,'이 강의실의 과제가 아닙니다.');
  if(action==='peerAssign'){
   if(!s.admin)deny(403,'교수자 전용입니다.');
   let round=await db.get('SELECT * FROM peer_rounds WHERE assignment=?',assignment);
   if(!round){
    const members=await db.all('SELECT id,name FROM members WHERE room=? ORDER BY id',s.room);
    const submissions=await db.all('SELECT id,owner,kind FROM submissions WHERE assignment=? ORDER BY created,rowid',assignment);
    if(new Set(submissions.map(v=>v.owner)).size<2)deny(400,'서로 다른 학생 2명 이상의 제출본이 필요합니다.');
    const plan=makePeerPlan(members,submissions);
    await db.run("INSERT OR IGNORE INTO peer_rounds SELECT ?,json_set(?,'$.rubric',json(COALESCE((SELECT criteria FROM assignment_rubrics WHERE assignment=?),?))),?",assignment,JSON.stringify(plan),assignment,JSON.stringify(defaultCourseRubric),Date.now());
   }
   return {ok:true};
  }
  const round=await db.get('SELECT * FROM peer_rounds WHERE assignment=?',assignment);
  const submission=str(x.submission,80),reviewer=s.admin?str(x.reviewer,80):s.id;
  const task=round&&JSON.parse(round.plan).tasks.find(t=>t.submission===submission&&t.reviewer===reviewer);
  if(!task)deny(403,'배정된 첨삭만 열 수 있습니다.');
  const row=await db.get('SELECT snapshot,created FROM submissions WHERE id=? AND assignment=?',submission,assignment);
  if(!row)deny(404,'제출본을 찾을 수 없습니다.');
  const oldReview=(await db.get('SELECT quote,feedback,completed FROM course_peer_reviews WHERE assignment=? AND reviewer=? AND submission=?',assignment,reviewer,submission))||null;
  if(action==='peerRead')return {...task,rubric:JSON.parse(round.plan).rubric||defaultCourseRubric,snapshot:JSON.parse(row.snapshot),created:row.created,review:oldReview?{...oldReview,items:peerItems(oldReview)}:null};
  if(s.admin)deny(403,'배정받은 학생만 첨삭을 작성할 수 있습니다.');
  const {feedback,quote}=packPeerItems(x,JSON.parse(row.snapshot).text,oldReview);
  await db.run('INSERT INTO course_peer_reviews VALUES(?,?,?,?,?,?) ON CONFLICT(assignment,reviewer,submission) DO UPDATE SET quote=excluded.quote,feedback=excluded.feedback,completed=excluded.completed',assignment,s.id,submission,quote,feedback,Date.now());
  return {ok:true};
 }
 if(action==='create'){
  if(!s.admin)deny(403,'교수자 전용입니다.');
  const title=str(x.title,120),prompt=str(x.prompt,8000);
  const min=x.minChars??0,max=x.maxChars??0,due=x.due??null;
  if(!Number.isInteger(min)||!Number.isInteger(max)||min<0||max<0||min>1000000||max>1000000||(max&&max<min))deny(400,'권장 분량을 확인하세요.');
  if(due!==null&&(!Number.isSafeInteger(due)||due<0||due>8640000000000000))deny(400,'마감 일시를 확인하세요.');
  const id=crypto.randomUUID();
  const create=['INSERT INTO assignments VALUES(?,?,?,?,?,?,?,?)',id,s.room,title,prompt,min,max,due,Date.now()];
  if(x.template!=null&&x.template!==''){
   if(typeof x.template!=='string'||x.template.includes('\0'))deny(400,'양식 내용을 확인하세요.');
   const template=str(x.template.replace(/\r\n?/g,'\n'),20000);
   const ops=[create,['INSERT INTO assignment_templates VALUES(?,?)',id,template]];
   if(x.sheet){
    if(!validSheet(x.sheet,template))deny(400,'답변 칸과 문서 크기를 확인하세요.');
    ops.push(['INSERT INTO assignment_forms VALUES(?,?)',id,JSON.stringify(x.sheet)]);
   }
   await db.batch(ops);
  }else await db.run(...create);
  return {id};
 }
 if(action==='list'){
  return {
   peer:await peerOverview(s,db),
   rubrics:await courseRubrics(s,db),
   assignments:await db.all('SELECT a.*,t.body AS template,f.data AS sheetData FROM assignments a LEFT JOIN assignment_templates t ON t.assignment=a.id LEFT JOIN assignment_forms f ON f.assignment=a.id WHERE a.room=? ORDER BY a.created DESC,a.id',s.room),
   members:await db.all('SELECT id,name FROM members WHERE room=? AND (? OR id=?) ORDER BY name,id',s.room,+s.admin,s.id),
   links:await db.all('SELECT p.* FROM assignment_papers p JOIN assignments a ON a.id=p.assignment WHERE a.room=? AND (? OR p.owner=?)',s.room,+s.admin,s.id),
   submissions:await db.all('SELECT v.id,v.assignment,v.owner,v.paper,v.kind,v.created,v.late,v.reviewed FROM submissions v JOIN assignments a ON a.id=v.assignment WHERE a.room=? AND (? OR v.owner=?) ORDER BY v.created,v.rowid',s.room,+s.admin,s.id)
  };
 }
 if(action==='snapshot'||action==='review'){
  const row=await db.get('SELECT v.* FROM submissions v JOIN assignments a ON a.id=v.assignment WHERE v.id=? AND a.room=? AND (? OR v.owner=?)',str(x.id,80),s.room,+s.admin,s.id);
  if(!row)deny(404,'제출본을 찾을 수 없습니다.');
  if(action==='review'){
   if(!s.admin)deny(403,'교수자 전용입니다.');
   await db.run('UPDATE submissions SET reviewed=? WHERE id=?',Date.now(),row.id);return {ok:true};
  }
  return {...row,snapshot:JSON.parse(row.snapshot)};
 }
 if(!['start','submit'].includes(action))deny(400,'과제 요청을 확인하세요.');
 if(s.admin)deny(403,'학생 계정으로 제출하세요.');
 const a=await db.get('SELECT a.*,t.body AS template,f.data AS sheetData FROM assignments a LEFT JOIN assignment_templates t ON t.assignment=a.id LEFT JOIN assignment_forms f ON f.assignment=a.id WHERE a.id=? AND a.room=?',str(x.assignment,80),s.room);
 if(!a)deny(404,'이 강의실의 과제가 아닙니다.');
 let link=await db.get('SELECT * FROM assignment_papers WHERE assignment=? AND owner=?',a.id,s.id);
 if(action==='start'){
  if(link){if(await db.get('SELECT 1 FROM manuscript_trash WHERE paper=?',link.paper))deny(410,'과제 원고가 휴지통에 있습니다. 먼저 복원하세요.');return {paper:link.paper};}
  if(a.template){
   if(x.targetPaper)deny(400,'양식 과제는 새 원고로 시작하세요.');
   const paper=crypto.randomUUID(),event={at:0,del:0,add:a.template,kind:'과제 양식',time:Date.now()};
   if(a.sheetData)event.sheet=JSON.parse(a.sheetData);
   // A concurrent start must never overwrite answers or leave an orphan paper.
   await db.batch([
    ['INSERT OR IGNORE INTO assignment_papers VALUES(?,?,?)',a.id,s.id,paper],
    ['INSERT INTO papers SELECT paper,owner,? FROM assignment_papers WHERE paper=?',a.title,paper],
    ["INSERT INTO docs(id,kind,data,rev) SELECT paper,'edits',?,1 FROM assignment_papers WHERE paper=?",JSON.stringify([event]),paper]
   ]);
   const current=await db.get('SELECT paper FROM assignment_papers WHERE assignment=? AND owner=?',a.id,s.id);
   return {paper:current.paper};
  }
  let paper;
  if(x.targetPaper){
   paper=str(x.targetPaper,160);if(await db.get('SELECT 1 FROM manuscript_trash WHERE paper=?',paper))deny(410,'휴지통 원고는 먼저 복원하세요.');
   if(!await db.get('SELECT 1 FROM manuscripts WHERE id=? AND owner=? AND room=?',paper,s.id,s.room))deny(403,'내 원고를 선택하세요.');
   if(await db.get('SELECT 1 FROM assignment_papers WHERE paper=?',paper))deny(409,'이미 다른 과제에 연결된 원고입니다.');
  }else{
   paper='assignment-'+a.id+'-'+s.id;
   await db.run('INSERT OR IGNORE INTO papers VALUES(?,?,?)',paper,s.id,a.title);
  }
  await db.run('INSERT OR IGNORE INTO assignment_papers VALUES(?,?,?)',a.id,s.id,paper);
  link=await db.get('SELECT * FROM assignment_papers WHERE assignment=? AND owner=?',a.id,s.id);
  if(!link)deny(409,'원고 연결 상태를 다시 확인하세요.');
  return {paper:link.paper};
 }
 if(!link)deny(400,'먼저 과제 원고를 시작하세요.');
 if(await db.get('SELECT 1 FROM manuscript_trash WHERE paper=?',link.paper))deny(410,'휴지통 원고는 먼저 복원하세요.');
 if(!['draft','revision'].includes(x.kind))deny(400,'초고 또는 수정본을 선택하세요.');
 const id=str(x.requestId,80);
 const previous=await db.get('SELECT * FROM submissions WHERE id=?',id);
 if(previous){if(previous.owner!==s.id||previous.assignment!==a.id||previous.kind!==x.kind)deny(409,'제출 요청을 다시 시작하세요.');return {id:previous.id};}
 if(x.kind==='revision'&&!await db.get("SELECT 1 FROM submissions WHERE assignment=? AND owner=? AND kind='draft'",a.id,s.id))deny(400,'초고를 먼저 제출하세요.');
 const doc=await db.get("SELECT data,rev FROM docs WHERE id=? AND kind='edits'",link.paper);
 if(!doc||doc.rev!==x.revision)deny(409,'최신 원고 저장을 확인한 뒤 다시 제출하세요.');
 const edits=JSON.parse(doc.data);let text='',notes={};
 for(const e of edits){text=text.slice(0,e.at)+e.add+text.slice(e.at+e.del);if(e.note)notes[e.note.id]=e.note.text;}
 if(!text.trim())deny(400,'빈 원고는 제출할 수 없습니다.');
 if(a.template&&text.replace(/\s|\[\[답변\]\]/g,'')===a.template.replace(/\s|\[\[답변\]\]/g,''))deny(400,'양식에 답변을 입력한 뒤 제출하세요.');
 const layout=JSON.parse((await db.get("SELECT data FROM docs WHERE id=? AND kind='layout'",link.paper))?.data||'[]');
 const answers=a.sheetData?sheetAnswers(edits,text):undefined;
 if(answers&&!answers.some(v=>v.trim()))deny(400,'답변을 작성하세요.');
 const snapshot=JSON.stringify({text,notes,layout:visibleLayout(layout,text),step:edits.length,revision:doc.rev,answers});
 const now=Date.now();
 await db.run('INSERT OR IGNORE INTO submissions(id,assignment,owner,paper,kind,snapshot,created,late) VALUES(?,?,?,?,?,?,?,?)',id,a.id,s.id,link.paper,x.kind,snapshot,now,a.due&&now>a.due?1:0);
 // A retried request must never expose or claim another student's submission.
 const saved=await db.get('SELECT owner,assignment,kind FROM submissions WHERE id=?',id);
 if(saved.owner!==s.id||saved.assignment!==a.id||saved.kind!==x.kind)deny(409,'제출 요청을 다시 시작하세요.');
 return {id};
}
module.exports={assignmentSchema,assignmentApi,packSharedAnchor,unpackSharedAnchor};
