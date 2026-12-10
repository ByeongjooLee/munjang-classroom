async function readApiResponse(response){
 const text=await response.text();let value;
 try{value=JSON.parse(text);if(!value||typeof value!=='object')throw Error();}
 catch{
  let endpoint='';try{endpoint=new URL(response.url).pathname}catch{}
  throw Object.assign(Error('서버 응답을 읽을 수 없습니다 (HTTP '+response.status+(endpoint?' · '+endpoint:'')+'). 잠시 후 다시 시도하세요. 작성 중인 내용이 있다면 복사해 보관하세요.'),{code:response.ok?502:response.status});
 }
 if(!response.ok)throw Object.assign(Error(typeof value.error==='string'?value.error:'요청을 처리하지 못했습니다 (HTTP '+response.status+').'),{code:response.status});
 return value;
}
