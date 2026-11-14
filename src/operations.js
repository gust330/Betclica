import {createHash} from 'node:crypto';

const lifetime=24*3600000;
function reject(status,reason,message,retryable=false){throw Object.assign(new Error(message),{status,reason,retryable});}
function canonical(value){
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
 return JSON.stringify(value);
}
export function pruneOperations(state){state.operations=(state.operations||[]).filter(row=>row.expires>Date.now());}
export function executeOnce(state,user,command,execute){
 const {operation,...payload}=command,now=Date.now();
 if(!operation||typeof operation.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(operation.id)||!Number.isSafeInteger(operation.createdAt)||operation.createdAt>now+60000)reject(400,'operation_invalid','O pedido precisa de um identificador e uma data válidos.');
 if(operation.createdAt<=now-lifetime)reject(409,'operation_expired','Este pedido expirou. Atualiza os dados e revê a ação antes de confirmar novamente.');
 const hash=createHash('sha256').update(canonical(payload)).digest('hex');
 pruneOperations(state);
 const previous=state.operations.find(row=>row.user===user&&row.id===operation.id.toLowerCase());
 if(previous){
  if(previous.hash!==hash||previous.createdAt!==operation.createdAt)reject(409,'operation_conflict','Este identificador já pertence a outro pedido. Revê a ação antes de confirmar.');
  return structuredClone(previous.result);
 }
 // shortcut: retain up to 1000 daily results per account; use a dedicated operation table before raising this limit.
 if(state.operations.filter(row=>row.user===user).length>=1000)reject(429,'operation_limit','Atingiste o limite de ações guardadas. Aguarda antes de tentar novamente.',true);
 const result=execute();
 state.operations.push({id:operation.id.toLowerCase(),user,createdAt:operation.createdAt,expires:operation.createdAt+lifetime,hash,result:structuredClone(result)});
 return result;
}
