// BEGIN MANUSCRIPT DETAILS
function nextFootnoteNumber(text){const used=new Set([...text.matchAll(/〔(\d+)〕/g)].map(m=>Number(m[1])));let id=1;while(used.has(id))id++;return id;}
function manuscriptDetails(layout){const v=layout?.[2];return v&&typeof v==='object'?{title:String(v.title||''),author:String(v.author||''),contents:String(v.contents||'')}:{title:'',author:'',contents:''};}
function manuscriptHeading(layout,fallback=''){const m=manuscriptDetails(layout);return [m.title||fallback,...(m.author?['저자: '+m.author]:[]),...(m.contents?['','목차',m.contents]:[])].filter((v,i,a)=>v!==''||i>0);}
const detailsPanel=document.createElement('fieldset');detailsPanel.className='manuscriptDetails';detailsPanel.innerHTML='<legend>제목 · 저자 · 목차</legend><label>제목<input id="manuscriptTitle" maxlength="200" placeholder="글의 제목"></label><label>저자<input id="manuscriptAuthor" maxlength="120" placeholder="이름 또는 필명"></label><label>목차<textarea id="manuscriptContents" maxlength="10000" rows="4" placeholder="1. 들어가며\n2. 본론\n3. 마치며"></textarea></label><small>본문과 별도로 자동 저장되며, 내려받는 파일과 과제 제출본에 포함됩니다.</small>';
body.closest('article').querySelector('hr').before(detailsPanel);
const detailFields=['manuscriptTitle','manuscriptAuthor','manuscriptContents'];
function syncManuscriptDetails(){const m=manuscriptDetails(get('layout'));detailFields.forEach((id,i)=>{const el=$(id),value=m[['title','author','contents'][i]];if(el.value!==value)el.value=value;el.readOnly=teacher||!seat.value;});}
for(const id of detailFields)$(id).addEventListener('input',()=>{if(teacher||!seat.value)return;const old=get('layout');put('layout',[old[0]||'left',old[1]||18,{...old[2],title:$(detailFields[0]).value,author:$(detailFields[1]).value,contents:$(detailFields[2]).value}]);});
// END MANUSCRIPT DETAILS
