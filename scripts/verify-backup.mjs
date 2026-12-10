import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export function verifyBackup(file){
 const sql=fs.readFileSync(file),db=new DatabaseSync(':memory:');
 try{
  db.exec(sql.toString('utf8'));
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Integrity check failed');
  const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(v=>v.name);
  const required=['rooms','members','papers','docs','assignments','submissions','peer_rounds','course_peer_reviews','direct_peer_requests','direct_peer_seen'];
  if(required.some(name=>!tables.includes(name)))throw Error('Required table missing');
  const counts={};for(const name of required)counts[name]=db.prepare('SELECT COUNT(*) AS n FROM "'+name+'"').get().n;
  if(db.prepare("SELECT COUNT(*) AS n FROM docs WHERE NOT json_valid(data) OR CASE WHEN json_valid(data) THEN json_type(data)<>'array' ELSE 1 END").get().n)throw Error('Invalid document JSON');
  for(const table of ['submissions','direct_peer_requests'])if(db.prepare('SELECT COUNT(*) AS n FROM '+table+' WHERE NOT json_valid(snapshot)').get().n)throw Error('Invalid snapshot JSON');
  return {verified:true,bytes:sql.length,sha256:createHash('sha256').update(sql).digest('hex'),tables:tables.length,counts};
 }finally{db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{console.log(JSON.stringify(verifyBackup(process.argv[2])))}catch{console.error('Backup restore verification failed. No production data was changed.');process.exitCode=1;}}
