const accountSchema=['CREATE TABLE IF NOT EXISTS account_recovery(member TEXT PRIMARY KEY,token_hash TEXT NOT NULL,secret_guard TEXT NOT NULL,expires INTEGER NOT NULL)','CREATE UNIQUE INDEX IF NOT EXISTS account_recovery_token ON account_recovery(token_hash)','CREATE TABLE IF NOT EXISTS recovery_limits(bucket TEXT PRIMARY KEY,n INTEGER NOT NULL,expires INTEGER NOT NULL)'];
async function accountApi(x,s,db,security){
 const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
 const field=(v,max=160)=>{if(typeof v!=='string'||!v.trim()||v.length>max)fail(400,'입력 내용을 확인하세요.');return v.trim()};
 const action=x.action||'list';
 if(action==='find'||action==='recover'){
  const room=field(x.room,80).normalize('NFC'),code=field(x.code,80);
  if(!/^[0-9]{4}$/.test(code))fail(400,'복구 코드와 강의실을 확인하세요.');
  const digest=await security.digest(code),now=Date.now();
  const bucket=await security.digest('recovery-limit:'+security.client);
  await db.run('DELETE FROM recovery_limits WHERE expires<=?',now);
  await db.run('INSERT INTO recovery_limits(bucket,n,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET n=n+1',bucket,now+15*60*1000);
  if((await db.get('SELECT n FROM recovery_limits WHERE bucket=?',bucket)).n>10)fail(429,'복구 코드 입력 횟수를 초과했습니다. 15분 후 다시 시도하세요.');
  const m=await db.get('SELECT m.id,m.name,m.room,r.secret_guard FROM account_recovery r JOIN members m ON m.id=r.member JOIN rooms c ON c.code=m.room WHERE r.token_hash=? AND r.expires>? AND m.secret=r.secret_guard AND (c.code=? COLLATE NOCASE OR c.title=? COLLATE NOCASE)',digest,now,room,room);
  if(!m)fail(400,'복구 코드가 잘못되었거나 만료·사용되었습니다. 교수자에게 새 코드를 요청하세요.');
  if(action==='find')return {name:m.name,room:m.room};
  const pass=field(x.pass);if(pass.length<4)fail(400,'새 비밀번호는 4자 이상으로 입력하세요.');
  const secret=await security.hash(pass);
  const updated=await db.run('UPDATE members SET secret=? WHERE id=? AND secret=? AND EXISTS(SELECT 1 FROM account_recovery WHERE member=? AND token_hash=? AND expires>?)',secret,m.id,m.secret_guard,m.id,digest,Date.now());
  if(!(updated.meta?.changes??updated.changes))fail(409,'이미 사용했거나 새로 발급된 코드입니다. 새 코드를 요청하세요.');
  await security.revoke(m.id);
  await db.run('DELETE FROM account_recovery WHERE member=? AND token_hash=?',m.id,digest);
  return {name:m.name,room:m.room,ok:true};
 }
 if(!s||s.expires<Date.now())fail(401,'다시 입장하세요.');
 if(!s.admin)fail(403,'교수자 전용입니다.');
 if(action==='list')return {accounts:await db.all('SELECT m.id,m.name,COUNT(p.id)+1 AS papers,CASE WHEN r.secret_guard=m.secret AND r.expires>? THEN r.expires ELSE NULL END AS recoveryExpires FROM members m LEFT JOIN papers p ON p.owner=m.id LEFT JOIN account_recovery r ON r.member=m.id WHERE m.room=? GROUP BY m.id ORDER BY m.name,m.id',Date.now(),s.room)};
 if(action!=='issue')fail(400,'요청을 확인하세요.');
 const id=field(x.id,80),m=await db.get('SELECT id,name,secret FROM members WHERE id=? AND room=?',id,s.room);
 if(!m)fail(404,'이 강의실의 학생이 아닙니다.');
 const expires=Date.now()+30*60*1000;
 await db.run('DELETE FROM account_recovery WHERE expires<=?',Date.now());
 const previous=await db.get('SELECT token_hash FROM account_recovery WHERE member=?',id);
 for(let attempt=0;attempt<30;attempt++){
  const code=security.random(),digest=await security.digest(code);
  if(digest===previous?.token_hash)continue;
  try{
   await db.run('INSERT INTO account_recovery(member,token_hash,secret_guard,expires) VALUES(?,?,?,?) ON CONFLICT(member) DO UPDATE SET token_hash=excluded.token_hash,secret_guard=excluded.secret_guard,expires=excluded.expires',id,digest,m.secret,expires);
   return {name:m.name,room:s.room,code,expires};
  }catch(e){if(!String(e.message).includes('UNIQUE constraint failed'))throw e}
 }
 fail(503,'코드를 발급하지 못했습니다. 잠시 후 다시 시도하세요.');
}
module.exports={accountSchema,accountApi};
