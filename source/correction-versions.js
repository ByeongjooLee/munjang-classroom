// BEGIN CORRECTION VERSIONS
const correctionSelections=new Map();
function correctionIndex(){const rows=get('correction');return Math.min(correctionSelections.get(seat.value)||0,Math.max(0,rows.length-1));}
function selectedCorrection(){return get('correction')[correctionIndex()];}
function saveCorrection(data){
 const rows=structuredClone(get('correction')),index=correctionIndex(),old=rows[index];
 rows[index]={...old,...data,id:old?.id||crypto.randomUUID(),title:old?.title||'첨삭본 1',created:old?.created||Date.now()};
 return put('correction',rows);
}
function createCorrectionVersion(duplicate){
 if(!teacher||locked)return;
 const rows=structuredClone(get('correction'));
 const data=duplicate?structuredClone(correctionData()):{base:draft,items:[],notes:{...notes},step:history.slice(0,pos??history.length).length};
 if(duplicate)data.items=data.items.map((m,i)=>({...m,seq:Date.now()+i}));
 rows.push({...data,id:crypto.randomUUID(),title:'첨삭본 '+(rows.length+1),created:Date.now()});
 if(put('correction',rows)){correctionSelections.set(seat.value,rows.length-1);showCorrection(true);$('markStatus').textContent='새 첨삭본을 만들었습니다. 학생도 첨삭본을 선택해 볼 수 있습니다.';}
}
function renderCorrectionVersions(){
 let bar=$('correctionVersions');
 if(!bar){
  bar=document.createElement('div');bar.id='correctionVersions';
  const label=document.createElement('label');label.textContent='교수자 첨삭본 ';const select=document.createElement('select');select.id='correctionVersion';select.setAttribute('aria-label','교수자 첨삭본 선택');label.append(select);bar.append(label);
  select.onchange=()=>{correctionSelections.set(seat.value,Number(select.value));showCorrection(true)};
  for(const [id,text,fn] of [['newCorrection','빈 첨삭본 만들기',()=>createCorrectionVersion(false)],['cloneCorrection','현재 첨삭본 복제',()=>createCorrectionVersion(true)]]){const b=document.createElement('button');b.id=id;b.textContent=text;b.onclick=fn;bar.append(b)}
  $('markedCopy').before(bar);
 }
 const select=$('correctionVersion'),rows=get('correction');select.replaceChildren();
 (rows.length?rows:[{title:'첨삭본 1'}]).forEach((r,i)=>{const o=document.createElement('option');o.value=i;o.textContent=r.title||'첨삭본 '+(i+1);select.append(o)});select.value=correctionIndex();
 $('newCorrection').hidden=$('cloneCorrection').hidden=!teacher;
}
// END CORRECTION VERSIONS
