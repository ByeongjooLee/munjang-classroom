// BEGIN PROVENANCE
// -3: assignment template (not a paste); -1: pasted verbatim; -2: edited from pasted text; >0: cited paste.
function advanceProvenance(state,e,mutable=false){
 const old=state.marks,removed=old.slice(e.at,e.at+e.del),hasSource=m=>m===-1||m===-2||m>0;
 if(!e.del&&!e.add.length)return state;
 const inherited=removed.some(hasSource)||state.pending===e.at||(!e.del&&hasSource(old[e.at-1])&&hasSource(old[e.at]));
 const mark=e.kind==='과제 양식'?-3:e.kind==='붙여넣기'?-1:e.note?0:inherited?-2:0;
 let marks;
 if(mutable){const len=old.length,start=Math.min(Math.max(0,e.at),len),end=Math.min(start+e.del,len),size=len-(end-start)+e.add.length;marks=old;if(size>len)marks.length=size;marks.copyWithin(start+e.add.length,end,len);marks.length=size;marks.fill(mark,start,start+e.add.length);}
 else marks=old.slice(0,e.at).concat(Array(e.add.length).fill(mark),old.slice(e.at+e.del));
 return {marks,pending:e.kind==='붙여넣기'||e.note?null:inherited?e.at+e.add.length:null};
}
function provenanceColor(mark,cited){return mark===-3?'template':mark===-2?'purple':mark!==0&&!cited.has(mark)?'red':'normal';}
// END PROVENANCE
