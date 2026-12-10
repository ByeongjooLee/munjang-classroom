async function selectStateDocs(s,db,after,known){
 const paged=after!==null,knownMap=new Map();
 for(const [id,kind,rev] of known){const k=JSON.stringify([id,kind]);if(!knownMap.has(k))knownMap.set(k,new Set());knownMap.get(k).add(rev);}
 // Read revisions once. Do not rescan json_each(known) for every document.
 const metadata=await db.all('SELECT d.rowid AS cursor,d.id,d.kind,d.rev FROM docs d JOIN manuscripts m ON m.id=d.id WHERE m.room=?'+(s.admin?'':' AND m.owner=?')+(paged?' AND d.rowid>?':'')+' ORDER BY d.rowid',s.room,...(s.admin?[]:[s.id]),...(paged?[+after]:[]));
 const changed=metadata.filter(d=>!knownMap.get(JSON.stringify([d.id,d.kind]))?.has(d.rev));
 const selected=paged?changed.slice(0,4):changed;if(!selected.length)return [];
 const rows=[];
 // Bind only permitted row IDs; batching also keeps legacy unpaged requests within SQL parameter limits.
 for(let i=0;i<selected.length;i+=80){const ids=selected.slice(i,i+80).map(d=>d.cursor);rows.push(...await db.all('SELECT rowid AS cursor,* FROM docs WHERE rowid IN ('+ids.map(()=>'?').join(',')+') ORDER BY rowid',...ids));}
 return rows;
}
module.exports={selectStateDocs};
