// BEGIN SYMBOL PICKER
const writingSymbols=[
 ['책·작품 제목',[['『','』','겹낫표'],['「','」','홑낫표'],['《','》','겹화살괄호·겹부등호'],['〈','〉','홑화살괄호'],['≪','≫','겹부등호(수학)']]],
 ['인용·괄호',[['“','”','큰따옴표'],['‘','’','작은따옴표'],['【','】','검은 괄호'],['〔','〕','대괄호'],['(',')','소괄호'],['[',']','대괄호(직선)']]],
 ['문장·목록',[['·','','가운뎃점'],['…','','말줄임표'],['……','','말줄임표 두 개'],['—','','줄표'],['※','','참고 표시'],['•','','목록 점'],['①','','동그라미 1'],['②','','동그라미 2'],['③','','동그라미 3'],['④','','동그라미 4'],['⑤','','동그라미 5']]],
 ['방향·비교',[['→','','오른쪽 화살표'],['←','','왼쪽 화살표'],['↔','','양쪽 화살표'],['⇒','','이중 화살표'],['±','','플러스마이너스'],['×','','곱하기'],['÷','','나누기'],['≠','','같지 않음'],['≤','','작거나 같음'],['≥','','크거나 같음']]]
];
const symbolButton=document.createElement('button');symbolButton.id='symbolButton';symbolButton.type='button';symbolButton.textContent='기호';symbolButton.setAttribute('aria-haspopup','dialog');$('tools').append(symbolButton);
const symbolDialog=document.createElement('dialog');symbolDialog.id='symbolDialog';symbolDialog.setAttribute('aria-labelledby','symbolTitle');symbolDialog.innerHTML='<h2 id="symbolTitle">기호 넣기</h2><p>기호를 누르면 입력하던 곳에 넣습니다. 문장을 선택하면 양쪽 기호로 감쌉니다. 제목·저자·목차에도 사용할 수 있습니다.</p><div id="symbolGroups"></div><p id="symbolStatus" role="status"></p><button type="button" id="closeSymbols">닫기</button>';document.body.append(symbolDialog);
let symbolTarget=body,symbolSelection;
for(const field of [body,...detailFields.map($)])field.addEventListener('focus',()=>{symbolTarget=field;});
symbolButton.onclick=()=>{if(teacher||locked||!seat.value||composing)return;const field=symbolTarget;symbolSelection={field,start:field.selectionStart,end:field.selectionEnd,value:field.value,paper:seat.value};$('symbolStatus').textContent='';symbolDialog.showModal();};
$('closeSymbols').onclick=()=>symbolDialog.close();
symbolDialog.addEventListener('close',()=>{symbolSelection?.field.focus();});
for(const [heading,symbols] of writingSymbols){const section=document.createElement('section'),title=document.createElement('h3'),grid=document.createElement('div');title.textContent=heading;grid.className='symbolGrid';section.append(title,grid);$('symbolGroups').append(section);
 for(const [open,close,name] of symbols){const button=document.createElement('button');button.type='button';button.textContent=open+close;button.title=name;button.setAttribute('aria-label',name+' '+open+close);grid.append(button);
 button.onclick=()=>{const s=symbolSelection;if(!s||teacher||locked||s.field.readOnly||seat.value!==s.paper||s.field.value!==s.value){$('symbolStatus').textContent='원고가 바뀌었습니다. 닫은 뒤 입력 위치를 다시 선택하세요.';return;}
 const chosen=s.value.slice(s.start,s.end),text=open+(close?chosen:'')+close;
 if(s.field.maxLength>=0&&s.value.length-(s.end-s.start)+text.length>s.field.maxLength){$('symbolStatus').textContent='입력 가능한 글자 수를 넘었습니다.';return;}
 if(s.field===body)before=[s.start,s.end];s.field.setRangeText(text,s.start,s.end,'end');
 if(s.field===body)record('기호');else s.field.dispatchEvent(new Event('input',{bubbles:true}));
 const caret=s.start+open.length+(close?chosen.length:0);s.field.setSelectionRange(caret,caret);symbolDialog.close();
 };
 }
}
// END SYMBOL PICKER
