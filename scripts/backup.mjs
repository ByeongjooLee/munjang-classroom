import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {verifyBackup} from './verify-backup.mjs';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.join(os.homedir(),'.munjang-backups','daily');
fs.mkdirSync(root,{recursive:true});
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const destination=path.join(root,'munjang-'+day+'.sql'),manifest=destination+'.json',lock=path.join(root,'.backup.lock');
let fd;
try{
 fd=fs.openSync(lock,'wx');fs.writeFileSync(fd,JSON.stringify({pid:process.pid,started:new Date().toISOString()}));
 if(fs.existsSync(destination)&&fs.existsSync(manifest)){
  const prior=JSON.parse(fs.readFileSync(manifest,'utf8')),check=verifyBackup(destination);
  if(check.sha256!==prior.sha256)throw Error('Backup checksum mismatch');
  console.log(JSON.stringify({status:'already-verified',file:destination,...check}));
 }else{
  const temporary=path.join(root,'munjang-'+day+'-'+Date.now()+'.partial.sql');
  const args=['wrangler','d1','export','munjang-classroom','--remote','--config',path.join(project,'source','wrangler.jsonc'),'--output',temporary];
  const quote=value=>{if(/["%!&|<>^\r\n]/.test(value))throw Error('Unsafe command argument');return '"'+value+'"'};
  const options={cwd:project,encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024,windowsHide:true,env:{...process.env,WRANGLER_HIDE_BANNER:'true'}};
  // CLI output can contain a signed download URL. Keep it in memory; never print or persist it.
  const result=process.platform==='win32'?spawnSync(process.env.ComSpec||'cmd.exe',['/d','/s','/c','npx '+args.map(quote).join(' ')],{...options,windowsVerbatimArguments:true}):spawnSync('npx',args,options);
  if(result.status!==0)throw Error('Export failed');
  const checked=verifyBackup(temporary);
  if(fs.existsSync(destination))throw Error('An unverified backup already exists; inspect it before replacing');
  fs.renameSync(temporary,destination);
  fs.writeFileSync(manifest,JSON.stringify({created:new Date().toISOString(),timezone:'Asia/Seoul',database:'munjang-classroom',...checked},null,2),{flag:'wx'});
  fs.writeFileSync(path.join(root,'latest.json'),JSON.stringify({file:destination,manifest,verifiedAt:new Date().toISOString(),...checked},null,2));
  console.log(JSON.stringify({status:'verified',file:destination,...checked}));
 }
}catch{
 console.error('Backup failed or another backup is running. Existing backups were preserved. Check Cloudflare sign-in, disk space and the private backup lock.');process.exitCode=1;
}finally{if(fd!==undefined){fs.closeSync(fd);fs.unlinkSync(lock);}}
