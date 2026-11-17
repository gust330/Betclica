export function prepareCommandOperation(key,body,{pending,save}){
 const rows=pending(),created=!rows[key],operation=rows[key]||{id:crypto.randomUUID(),createdAt:Date.now()};
 if(Date.now()-operation.createdAt>=86400000){const error=new Error('Esta confirmação tem mais de 24 horas. Confere o estado da liga e revê a operação antes de enviar outra.');error.operationKey=key;throw error;}
 rows[key]=operation;save(rows);return {key,body:{...body,operation},created};
}
export function releaseCashoutPreparation(slot,{pending,save}){
 // An operation adopted after a lost acknowledgement may already have moved
 // money. Only a newly-created prearm that this view never sent is disposable.
 if(!slot?.ready?.created||slot.sent)return;
 const rows=pending();if(rows[slot.ready.key]?.id===slot.ready.body.operation.id){delete rows[slot.ready.key];save(rows);}
}
export async function prepareCashoutOperation(slot,body,{key,isCurrent,...storage}){
 const operationKey=await key(body);
 if(!isCurrent(slot))return;
 slot.ready=prepareCommandOperation(operationKey,body,storage);
}
