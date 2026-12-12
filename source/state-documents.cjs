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
function validProofDocument(raw,kind){
 if(kind==='responses'){
  if(typeof raw!=='string'||raw.length>450000)return false;
  let list;try{list=JSON.parse(raw)}catch{return false}
  const index=n=>Number.isSafeInteger(n)&&n>=0;
  return Array.isArray(list)&&list.length<=500&&list.every(r=>r&&Object.keys(r).length===9&&typeof r.id==='string'&&/^[a-f0-9]{64}$/.test(r.id)
   &&['반영','일부 반영','미반영','보류'].includes(r.status)&&typeof r.note==='string'&&r.note.trim()&&r.note.length<=1000
   &&[r.step,r.from,r.at,r.time,r.start,r.end].every(index)&&r.from<=r.step&&r.end>=r.start&&r.end-r.start<=2000&&r.at<8640000000000000)
   &&new Set(list.map(r=>r.id)).size===list.length;
 }

 if(typeof raw!=='string'||raw.length>16000)return false;
 let docs;try{docs=JSON.parse(raw)}catch{return false}
 const stamp=n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000;
 if(!Array.isArray(docs)||docs.length!==1)return false;
 const d=docs[0];
 return !!d&&Object.keys(d).length===3&&stamp(d.updated)&&Array.isArray(d.checks)&&d.checks.length===4&&d.checks.every(v=>typeof v==='boolean')
  &&Array.isArray(d.bases)&&d.bases.length<=100&&d.bases.every(v=>v&&Object.keys(v).length===3&&Number.isSafeInteger(v.count)&&v.count>0&&stamp(v.time)&&stamp(v.at));
}
module.exports={selectStateDocs,validProofDocument};
