import {randomBytes,randomUUID} from 'node:crypto';
import {publicCasinoRound} from './casino.js';
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
export function accountForId(s,id){const user=s.users.find(u=>u.id===id&&!u.deletedAt);if(!user)throw Object.assign(new Error('Esta conta já não está disponível. Inicia sessão novamente.'),{status:401});return user;}
export const activeMembers=(s,g)=>g.members.filter(id=>s.users.some(u=>u.id===id&&!u.deletedAt));
function ownRecords(source,id){
 return {
  casinoRounds:(source.casinoRounds||[]).filter(row=>row.user===id).map(publicCasinoRound),
  bets:(source.bets||[]).filter(row=>row.user===id),
  challenges:(source.challenges||[]).filter(row=>row.user===id||row.opponent===id),
  pools:(source.pools||[]).filter(row=>row.user===id||row.entries.some(e=>e.user===id)).map(({entries,payments,...row})=>({...row,entries:entries.filter(e=>e.user===id),payment:payments?.[id]||0})),
  ledger:(source.ledger||[]).filter(row=>row.user===id),
  votes:(source.votes||[]).filter(row=>row.user===id||row.yes.includes(id)||row.eligible?.includes(id)).map(row=>row.user===id?row:{id:row.id,kind:row.kind,status:row.status,eligible:!!row.eligible?.includes(id),approvedByMe:row.yes.includes(id)})
 };
}
export function accountData(s,id){
 const u=accountForId(s,id),account=Object.fromEntries(['id','name','email','googleSub','initials','color','title','joined'].filter(key=>u[key]!==undefined).map(key=>[key,u[key]]));
 const groups=s.groups.filter(g=>g.members.includes(id)).map(g=>({id:g.id,name:g.name,season:g.season,host:g.host===id,wallet:s.wallets[g.id]?.[id],...ownRecords({casinoRounds:(s.casinoRounds||[]).filter(r=>r.group===g.id),bets:s.bets.filter(b=>b.group===g.id),challenges:s.challenges.filter(c=>c.group===g.id),pools:s.pools.filter(p=>p.group===g.id),ledger:s.ledger.filter(l=>l.group===g.id),votes:s.votes.filter(v=>v.group===g.id)},id),history:(g.history||[]).map(h=>({season:h.season,name:h.name,start:h.start,end:h.end,ranking:h.ranking?.filter(row=>row.id===id),...ownRecords(h,id)}))}));
 return structuredClone({format:'betclica-account',version:1,exportedAt:Date.now(),account,groups,messages:s.messages.filter(m=>m.user===id),reactions:s.messages.flatMap(m=>Object.entries(m.reactions).filter(([,users])=>users.includes(id)).map(([emoji])=>({message:m.id,group:m.group,emoji}))),awards:(s.awards||[]).filter(a=>a.user===id),audit:(s.audit||[]).filter(row=>row.user===id||row.target===id),boosts:s.boosts.filter(key=>key.endsWith(':'+id))});
}
export function transferHost(s,id,group,target){
 accountForId(s,id);const g=s.groups.find(g=>g.id===group);assert(g?.host===id,'Só o anfitrião pode transferir a liga.');assert(target!==id&&activeMembers(s,g).includes(target),'Escolhe outro membro ativo da liga.');
 g.host=target;g.invite=randomBytes(32).toString('base64url');g.inviteExpires=Date.now()+7*86400000;
 (s.audit??=[]).push({id:randomUUID(),group,user:id,target,kind:'host-transfer',at:Date.now()});return {id:group,host:target};
}
export function removeAccount(s,id,confirmation){
 const u=accountForId(s,id);assert(confirmation==='ELIMINAR','Escreve ELIMINAR para confirmar.');
 const shared=s.groups.filter(g=>g.host===id&&activeMembers(s,g).some(member=>member!==id));assert(!shared.length,'Transfere primeiro o papel de anfitrião: '+shared.map(g=>g.name).join(', ')+'.');
 const email=u.email,at=Date.now(),neutral={name:'Conta eliminada',initials:'—',color:'silver',title:'',deletedAt:at};
 for(const key of Object.keys(u))if(key!=='id')delete u[key];Object.assign(u,neutral);
 for(const g of s.groups){
  if(g.host===id){g.closed=true;g.invite='';g.inviteExpires=0;}
  for(const h of g.history||[])for(const row of h.ranking||[])if(row.id===id){Object.assign(row,neutral);for(const key of ['email','googleSub','joined'])delete row[key];}
 }
 for(const m of s.messages){
  if(m.user===id)Object.assign(m,{text:'Mensagem removida.',receipt:null,reply:null,reactions:{},removed:true});
  else for(const [emoji,users]of Object.entries(m.reactions))m.reactions[emoji]=users.filter(user=>user!==id);
 }
 s.operations=(s.operations||[]).filter(row=>row.user!==id);
 const messages=new Map(s.messages.map(m=>[m.id,m]));
 for(const row of s.operations)if(row.result&&typeof row.result==='object'&&'text'in row.result&&messages.has(row.result.id))row.result=structuredClone(messages.get(row.result.id));
 (s.audit??=[]).push({id:randomUUID(),user:id,kind:'account-removal',at});return {email};
}
