import {maxReturn as solarMax,SOLARIS_VERSION} from '../public/solaris.js';
import { randomUUID } from 'node:crypto';
import {prepareCasino,resolveCasinoRound,publicCasinoRound,casinoSnapshot,startCasinoCrash,resolveCasinoCrash,casinoCrashDue} from './casino.js';
import {CRASH_VERSIONS} from '../public/crash-rules.js';
import { payoutCents } from '../public/money.js';
import {selectionLabel,normalizeResult,legOutcome,resultConflicts,quoteUpdatedAt,supportsBetting} from '../public/markets.js';
import {proposeCorrection,proposePromotion,governanceVote} from './governance.js';
import {accountForId,activeMembers,transferHost} from './accounts.js';

const fail = (condition, message) => { if (!condition) throw new Error(message); };
const id = () => randomUUID();
const visibleUser = u => ({id:u.id,name:u.name,initials:u.initials,color:u.color,title:u.title||'',deleted:!!u.deletedAt});
export function createDemo(now = Date.now()) {
  const users = [ ['u1','Gustavo','GU','lime'], ['u2','Inês','IN','coral'], ['u3','Miguel','MI','blue'], ['u4','Beatriz','BE','mint'], ['u5','Diogo','DI','gold'], ['u6','Rita','RI','rose'] ].map(([id,name,initials,color])=>({id,name,initials,color}));
  const group = (gid,name,members) => ({id:gid,name,members,host:'u1',start:now,end:now+30*86400000,bankroll:100000,rescueAmount:25000,rescueCount:2,rescueThreshold:1000,invite:id(),demo:true});
  const groups=[group('g1','Betclica dos amigos',users.map(u=>u.id)),group('g2','Liga de sábado',['u1','u3','u4'])];
  const events = [
    ['e1','football','Liga Portugal','FC Porto','SL Benfica',2.35,3.25,2.95,'POR','SLB','blue','coral',2],
    ['e2','football','Premier League','Arsenal','Chelsea',1.82,3.80,4.20,'ARS','CHE','coral','blue',3],
    ['e3','football','La Liga','Real Madrid','Barcelona',2.10,3.60,3.10,'RMA','BAR','silver','blue',5],
    ['e4','basketball','NBA','Boston Celtics','LA Lakers',1.72,null,2.20,'BOS','LAL','mint','gold',7],
    ['e6','basketball','EuroLeague','Real Madrid','Olympiacos',1.65,null,2.35,'RMA','OLY','silver','coral',6],
    ['e8','football','Liga Portugal','Sporting CP','SC Braga',1.68,3.90,4.80,'SCP','SCB','mint','coral',26],
  ].map(([id,sport,league,home,away,h,d,a,homeCode,awayCode,homeColor,awayColor,hours])=>({id,sport,league,home,away,homeCode,awayCode,homeColor,awayColor,start:now+hours*3600000,outcomes:{home:h,...d?{draw:d}:{},away:a},result:null,demo:true,updated:now}));
  const wallets=Object.fromEntries(groups.map(g=>[g.id,Object.fromEntries(g.members.map(u=>[u,{cash:100000,grants:0,rescues:0}]))]));
  const ledger=[];
  // Demonstration history is explicit and balances reconcile to its entries.
  for(const [user,profit] of [['u2',28450],['u3',18200],['u4',9650],['u5',-4200],['u6',-8750]]) {
    wallets.g1[user].cash+=profit; ledger.push({id:id(),group:'g1',user,amount:profit,kind:'demo-history',at:now-86400000,label:'Histórico de demonstração'});
  }
  return {version:1,users,groups,wallets,events,bets:[],challenges:[],pools:[],messages:[{id:id(),group:'g1',user:'u2',text:'O clássico merece um palpite. Quem alinha?',at:now-720000,reactions:{},reply:null},{id:id(),group:'g1',user:'u3',text:'Já estou a estudar as odds 👀',at:now-540000,reactions:{},reply:null}],ledger,votes:[],boosts:[],feed:{configured:false,updated:null,error:null}};
}
function member(s,user,group) {
  accountForId(s,user);
  const g=s.groups.find(g=>g.id===group); fail(g?.members.includes(user),'Não pertences a esta liga.'); return g;
}
function active(g) { fail(!g.closed && Date.now()<g.end,'A época terminou. As apostas pendentes serão liquidadas.'); }
function eventFor(s,e) { const event=s.events.find(x=>x.id===e); fail(event,'Jogo não encontrado.'); return event; }
function openEvent(s,e,outcome) { const event=eventFor(s,e);fail(supportsBetting(event),'Este desporto já não aceita novas entradas.');fail(!event.settlementDeadline||(event.start<event.settlementDeadline&&Date.now()<event.settlementDeadline),'Encontro adiado para além do prazo de liquidação. Entradas suspensas.'); fail(!event.result && event.start>Date.now(),'Este jogo já não aceita apostas.'); fail(event.demo || Date.now()-quoteUpdatedAt(event,outcome)<15*60000,'Odds desatualizadas. Aguarda a atualização.'); return event; }
function pick(s,leg) { const e=openEvent(s,leg.event,leg.outcome); fail(Object.hasOwn(e.outcomes,leg.outcome),'Resultado inválido.');if(leg.odds!==undefined&&leg.odds!==e.outcomes[leg.outcome])throw Object.assign(new Error('As odds mudaram. Remove a seleção e volta a escolhê-la.'),{status:409,reason:'odds_changed',retryable:false}); return {...leg,odds:e.outcomes[leg.outcome],label:`${e.home} × ${e.away}`,selection:selectionLabel(e,leg.outcome),deadline:e.demo?null:e.settlementDeadline||e.start+48*3600000,market:e.marketInfo?.[leg.outcome]?structuredClone(e.marketInfo[leg.outcome]):null}; }
function cash(s,user,group,amount,kind,label) { const w=s.wallets[group][user]; fail(Number.isSafeInteger(amount)&&Number.isSafeInteger(w.cash+amount),'Montante inválido.'); fail(amount>=0||w.cash+amount>=0,'Saldo insuficiente.'); w.cash+=amount; s.ledger.push({id:id(),group,user,amount,kind,label,at:Date.now()}); }
function markDeadline(s,event){const e=eventFor(s,event);if(!e.demo)e.settlementDeadline??=e.start+48*3600000;}
function stakeValid(stake) { fail(Number.isSafeInteger(stake)&&stake>0&&stake<=100000000,'Introduz um valor válido, em cêntimos inteiros.'); }
function assets(s,user,group) {
  return s.bets.filter(b=>b.group===group&&b.user===user&&b.status==='pending').reduce((a,b)=>a+b.stake,0)
    +s.challenges.filter(c=>c.group===group&&['open','matched'].includes(c.status)).reduce((a,c)=>a+((c.user===user||c.opponent===user)?c.stake:0),0)
    +s.pools.filter(p=>p.group===group&&p.status==='open').flatMap(p=>p.entries).filter(e=>e.user===user).reduce((a,e)=>a+e.stake,0)
    +(s.casinoRounds||[]).filter(r=>r.group===group&&r.user===user&&r.status==='running').reduce((a,r)=>a+r.stake,0);
}
function modeProfit(s,user,group){
 const sportsbook=s.bets.filter(b=>b.group===group&&b.user===user&&b.status!=='pending').reduce((a,b)=>a+(b.payout||0)-b.stake,0);
 const friends=s.challenges.filter(c=>c.group===group&&c.status==='settled'&&(c.user===user||c.opponent===user)).reduce((a,c)=>a+(c.winner===user?c.stake:-c.stake),0);
 const pools=s.pools.filter(p=>p.group===group&&p.status==='settled').reduce((a,p)=>a+(p.payments?.[user]||0)-p.entries.filter(e=>e.user===user).reduce((n,e)=>n+e.stake,0),0);
 const casino=(s.casinoRounds||[]).filter(r=>r.group===group&&r.user===user&&r.status==='settled').reduce((sum,r)=>sum+r.payout-r.stake,0);
 return {sportsbook,friends,pools,casino};
}
function pageRows(rows,before,reverse=false){
  const end=before===undefined||before===null?rows.length:rows.findIndex(row=>row.id===before);
  fail(end>=0,'A página de histórico já não está disponível.');
  const first=Math.max(0,end-50),page=rows.slice(first,end);
  return {rows:reverse?page.slice().reverse():page,page:{hasMore:first>0,before:page[0]?.id||null}};
}
function receiptContext(s,g,messages){
  const wanted=new Set(messages.map(m=>m.receipt).filter(Boolean));
  return [...s.bets.filter(b=>b.group===g.id),...(g.history||[]).flatMap(h=>h.bets||[])].filter(b=>wanted.has(b.id));
}
export function messagePage(s,user,group,before){
  const g=member(s,user,group),all=s.messages.filter(m=>m.group===group),page=pageRows(all,before);
  const shown=new Set(page.rows.map(m=>m.id)),replies=new Set(page.rows.map(m=>m.reply).filter(Boolean));
  const replyContext=all.filter(m=>replies.has(m.id)&&!shown.has(m.id));
  return {messages:page.rows,replyContext,receipts:receiptContext(s,g,[...page.rows,...replyContext]),messagePage:page.page};
}
export function ledgerPage(s,user,group,before){
  member(s,user,group);const page=pageRows(s.ledger.filter(l=>l.group===group&&l.user===user),before,true);
  return {ledger:page.rows,ledgerPage:page.page};
}
export function seasonHistory(s,user,group,season){
  const g=member(s,user,group);fail(Number.isSafeInteger(season)&&season>0,'Época inválida.');
  const history=(g.history||[]).find(h=>h.season===season);fail(history,'Época não encontrada.');return {...history,bets:history.bets.filter(b=>b.user===user),ledger:history.ledger.filter(l=>l.user===user),casinoRounds:(history.casinoRounds||[]).filter(r=>r.user===user).map(publicCasinoRound)};
}
function visiblePool(s,p,user){
  const events=p.events.map(id=>eventFor(s,id)),revealAt=Math.min(...events.map(e=>e.start));
  const hidden=p.status==='open'&&revealAt>Date.now()&&!events.some(e=>e.result);
  return {...p,picksRevealAt:revealAt,entries:p.entries.map(entry=>hidden&&entry.user!==user?{...entry,picks:[],picksHidden:true}:{...entry,picksHidden:false})};
}
export function activityPage(s,user,group,type,before){
  member(s,user,group);fail(['bets','challenges','pools'].includes(type),'Histórico inválido.');
  const records=s[type].filter(row=>row.group===group&&(type!=='bets'||row.user===user));
  const active=type==='bets'?row=>row.status==='pending':type==='challenges'?row=>['open','matched'].includes(row.status):row=>row.status==='open';
  const page=pageRows(records.filter(row=>!active(row)),before,true);
  return {type,records:page.rows.map(row=>type==='pools'?visiblePool(s,row,user):row),activityPage:page.page};
}
export function snapshot(s,user,group) {
  const g=member(s,user,group); const ranking=activeMembers(s,g).map(uid=>{const w=s.wallets[group][uid],reserved=assets(s,uid,group); return {...visibleUser(s.users.find(u=>u.id===uid)),...w,reserved,byMode:modeProfit(s,uid,group),profit:w.cash+reserved-g.bankroll-w.grants};}).sort((a,b)=>b.profit-a.profit||a.id.localeCompare(b.id));
  const pages=Object.fromEntries(['bets','challenges','pools'].map(type=>[type,activityPage(s,user,group,type)]));
  const recent=Object.fromEntries(Object.entries(pages).map(([type,page])=>{const current=s[type].filter(row=>row.group===group&&(type!=='bets'||row.user===user)&&(type==='bets'?row.status==='pending':type==='challenges'?['open','matched'].includes(row.status):row.status==='open'));return [type,[...current,...page.records.slice().reverse()]];}));
  const history=(g.history||[]).map(({season,name,start,end,bankroll,ranking})=>({season,name,start,end,bankroll,ranking}));
  const chatAuthors=new Set(s.messages.filter(m=>m.group===group).map(m=>m.user));
  return {user,group:{...g,members:activeMembers(s,g),history,invite:g.host===user?g.invite:undefined},groups:s.groups.filter(g=>g.members.includes(user)).map(g=>({id:g.id,name:g.name,members:activeMembers(s,g),host:g.host,season:g.season,demo:g.demo})),users:s.users.filter(u=>g.members.includes(u.id)||u.deletedAt&&chatAuthors.has(u.id)).map(visibleUser),awards:(s.awards||[]).filter(a=>a.group===group),me:ranking.find(u=>u.id===user),ranking,events:s.events.filter(e=>Boolean(e.demo)===Boolean(g.demo)), casino:casinoSnapshot(s,user,g),bets:recent.bets,challenges:recent.challenges,pools:recent.pools.map(p=>visiblePool(s,p,user)),activityPages:Object.fromEntries(Object.entries(pages).map(([type,page])=>[type,page.activityPage])),...messagePage(s,user,group),...ledgerPage(s,user,group),votes:s.votes.filter(v=>v.group===group),promotion:promotionFor(g),boostUsed:s.boosts.includes(promotionKey(g,user)),feed:s.feed};
}
export function execute(s,user,c,receivedAt) {
  const g=member(s,user,c.group); const group=c.group;
  if(['bet','challenge','accept','pool','enter','rescue','casinoPrepare','casinoPlay','casinoCrashStart'].includes(c.type)) active(g);
  fail((c.legs===undefined||Array.isArray(c.legs))&&(c.events===undefined||Array.isArray(c.events)),'Seleções inválidas.');
  const requested=[...(c.legs||[]).map(l=>l.event),...(c.events||[]),...(c.event?[c.event]:[])];
  for(const event of requested) fail(Boolean(eventFor(s,event).demo)===Boolean(g.demo),'Este jogo não pertence ao modo da liga.');
  if(c.type==='casinoPrepare')return prepareCasino(s,user,g);
  if(c.type==='casinoCrashStart'){
    stakeValid(c.stake);fail(c.stake<=10000000&&c.stake<=s.wallets[group][user].cash,'Entrada inválida ou saldo insuficiente.');
    fail(Number.isSafeInteger(s.wallets[group][user].cash-c.stake+c.stake*100),'Saldo fora do limite suportado.');
    const {round,record}=startCasinoCrash(s,user,g,c);
    cash(s,user,group,-c.stake,'casino-stake','Casino · crash');Object.assign(round,record);return publicCasinoRound(round);
  }
  if(c.type==='casinoCrashCashout'){
    const round=(s.casinoRounds||[]).find(r=>r.id===c.round&&r.user===user&&r.group===group&&r.season===g.season&&CRASH_VERSIONS.includes(r.version));
    fail(round&&['running','settled'].includes(round.status),'Ronda Crash não encontrada.');
    if(round.status==='settled')return publicCasinoRound(round);
    // The server timestamps a complete request; the lock chooses a single settlement.
    const record=resolveCasinoCrash(round,receivedAt??Date.now(),true);fail(record,'A ronda ainda não arrancou.');
    finishCasinoCrash(s,round,record);
    prepareCasino(s,user,g);return publicCasinoRound(round);
  }
  if(c.type==='casinoPlay'){
    stakeValid(c.stake);fail(c.stake<=s.wallets[group][user].cash,'Saldo insuficiente.');
    // Reject an unsafe balance before drawing, independently of win or loss.
    const maxReturn=c.game==='slots'&&c.rulesVersion===SOLARIS_VERSION?solarMax:100;
    fail(Number.isSafeInteger(s.wallets[group][user].cash-c.stake+c.stake*maxReturn),'Saldo fora do limite suportado.');
    const {round,record}=resolveCasinoRound(s,user,g,c);
    fail(Number.isSafeInteger(s.wallets[group][user].cash-c.stake+record.payout),'Saldo fora do limite suportado.');
    cash(s,user,group,-c.stake,'casino-stake','Casino · '+record.game);
    if(record.payout)cash(s,user,group,record.payout,'casino-payout','Casino · '+record.game);
    Object.assign(round,record);prepareCasino(s,user,g);return publicCasinoRound(round);
  }
  if(c.type==='bet') {
    stakeValid(c.stake); fail(Array.isArray(c.legs)&&c.legs.length>0&&c.legs.length<=10,'Seleciona entre 1 e 10 jogos.');
    fail(new Set(c.legs.map(l=>l.event)).size===c.legs.length,'Uma seleção por jogo nas múltiplas.');
    if(!g.demo)fail(c.legs.every(l=>typeof l.odds==='number'),'Revê as odds antes de confirmar.');
    const legs=c.legs.map(l=>pick(s,l)); const odds=legs.reduce((n,l)=>n*l.odds,1); fail(Number.isFinite(odds)&&odds<=10000,'Odd combinada demasiado elevada.');
    const promotion=promotionFor(g);const boostKey=promotionKey(g,user);
    if(c.boost){fail(promotion&&promotion.expires>Date.now(),'Não existe um boost ativo.');fail(!s.boosts.includes(boostKey),'Já utilizaste este boost.');fail(c.stake<=promotion.cap,`O boost aceita no máximo ${promotion.cap/100} €.`);}
    const b={id:id(),group,user,stake:c.stake,legs,odds,boost:!!c.boost,boostPercent:c.boost?promotion.percent:0,status:'pending',at:Date.now()};
    cash(s,user,group,-c.stake,'stake','Aposta desportiva'); s.bets.push(b);for(const leg of legs){markDeadline(s,leg.event);if(leg.market?.kind==='player')eventFor(s,leg.event).playerResultsRequired=true;if(leg.market?.kind==='stat_total')eventFor(s,leg.event).statResultsRequired=true;} if(c.boost)s.boosts.push(boostKey); return b;
  }
  if(c.type==='challenge') {
    stakeValid(c.stake); const leg=pick(s,{event:c.event,outcome:c.outcome}); fail(['home','away'].includes(c.outcome),'Escolhe uma equipa. Empate devolve as duas entradas.');
    const v={id:id(),group,user,stake:c.stake,event:c.event,outcome:c.outcome,status:'open',at:Date.now(),label:leg.label}; cash(s,user,group,-c.stake,'challenge','Desafio entre amigos');s.challenges.push(v);markDeadline(s,v.event);return v;
  }
  if(c.type==='accept') {
    const v=s.challenges.find(v=>v.id===c.id&&v.group===group);fail(v?.status==='open'&&v.user!==user,'Desafio indisponível.');openEvent(s,v.event);
    cash(s,user,group,-v.stake,'challenge','Desafio aceite');v.opponent=user;v.status='matched';return v;
  }
  if(c.type==='cancelChallenge') {
    const v=s.challenges.find(v=>v.id===c.id&&v.group===group);fail(v?.status==='open'&&v.user===user,'Não podes cancelar este desafio.');cash(s,user,group,v.stake,'refund','Desafio cancelado');v.status='void';v.cancelled=true;return v;
  }
  if(c.type==='pool') {
    const title=String(c.title||'').trim();fail(title.length>=3&&title.length<=80,'O nome deve ter entre 3 e 80 caracteres.');
    fail(['match','matchday'].includes(c.format),'Formato inválido.');fail(Array.isArray(c.events)&&c.events.length>0&&c.events.length<=8,'Seleciona até 8 jogos.');
    fail(new Set(c.events).size===c.events.length,'Jogos repetidos.');if(c.format==='match')fail(c.events.length===1,'O pote simples usa um jogo.');
    c.events.forEach(e=>openEvent(s,e));stakeValid(c.entry);
    const p={id:id(),group,user,title,format:c.format,events:c.events,entry:c.entry,entries:[],status:'open',at:Date.now()};s.pools.push(p);return p;
  }
  if(c.type==='enter') {
    const p=s.pools.find(p=>p.id===c.id&&p.group===group);fail(p?.status==='open','Pote indisponível.');fail(!p.entries.some(e=>e.user===user),'Já participas neste pote.');
    p.events.forEach(e=>openEvent(s,e));fail(Array.isArray(c.picks)&&c.picks.length===p.events.length,'Preenche todos os palpites.');
    fail(new Set(c.picks.map(l=>l.event)).size===p.events.length&&c.picks.every(l=>p.events.includes(l.event)),'Palpites inválidos.');
    c.picks.forEach(l=>{fail(['home','away','draw'].includes(l.outcome),'Nos potes, escolhe o vencedor ou empate.');pick(s,l);});const stake=p.format==='matchday'?p.entry:c.stake;stakeValid(stake);cash(s,user,group,-stake,'pool',p.title);const entry={user,stake,picks:c.picks};p.entries.push(entry);for(const event of p.events)markDeadline(s,event);return entry;
  }
  if(c.type==='rescue') {
    const w=s.wallets[group][user];fail(w.cash+assets(s,user,group)<g.rescueThreshold&&w.rescues<g.rescueCount,'Não reúnes as condições de resgate.');cash(s,user,group,g.rescueAmount,'rescue','Resgate da época');w.grants+=g.rescueAmount;w.rescues++;return w;
  }
  if(c.type==='message') {
    const text=String(c.text||'').trim();fail(text.length>0&&text.length<=2000,'Escreve uma mensagem até 2000 caracteres.');
    if(c.reply)fail(s.messages.some(m=>m.id===c.reply&&m.group===group),'Mensagem original inexistente.');
    if(c.receipt)fail(s.bets.some(b=>b.id===c.receipt&&b.group===group&&b.user===user),'Aposta não encontrada.');
    const m={id:id(),group,user,text,reply:c.reply||null,receipt:c.receipt||null,reactions:{},at:Date.now()};s.messages.push(m);return m;
  }
  if(c.type==='react') {
    fail(['🔥','👏','😂','💚'].includes(c.emoji),'Reação inválida.');const m=s.messages.find(m=>m.id===c.id&&m.group===group);fail(m&&!m.removed,'Mensagem não encontrada ou removida.');const set=new Set(m.reactions[c.emoji]||[]);set.has(user)?set.delete(user):set.add(user);m.reactions[c.emoji]=[...set];return m;
  }
  if(c.type==='propose') {
    fail(g.host===user,'Só o anfitrião pode propor alterações.');const changes={};for(const key of ['rescueAmount','rescueCount','rescueThreshold']) if(Object.hasOwn(c.changes||{},key)){fail(Number.isSafeInteger(c.changes[key])&&c.changes[key]>=0&&c.changes[key]<=10000000,'Regra inválida.');changes[key]=c.changes[key];}
    fail(Object.keys(changes).length>0,'Sem alterações.');const v={id:id(),group,user,changes,eligible:activeMembers(s,g),yes:[user],expires:Date.now()+48*3600000,status:'pending'};if(v.yes.length>v.eligible.length/2){Object.assign(g,changes);v.status='approved';}s.votes.push(v);return v;
  }
  if(c.type==='transferHost')return transferHost(s,user,group,c.target);
  if(c.type==='correction')return proposeCorrection(s,user,c);
  if(c.type==='promotion')return proposePromotion(s,user,c);
  if(c.type==='vote'&&s.votes.some(v=>v.id===c.id&&v.group===group&&v.kind))return governanceVote(s,user,c);
  if(c.type==='vote') {
    const v=s.votes.find(v=>v.id===c.id&&v.group===group);fail(v?.status==='pending'&&v.expires>Date.now()&&v.eligible.includes(user),'Votação indisponível.');fail(!v.yes.includes(user),'Já aprovaste esta proposta.');v.yes.push(user);if(v.yes.length>v.eligible.length/2){Object.assign(g,v.changes);v.status='approved';}return v;
  }
  throw new Error('Operação desconhecida.');
}
export function splitPot(total,winners){
  const weight=winners.reduce((a,w)=>a+BigInt(w.weight),0n);if(!weight)return {};
  const rows=winners.map(w=>({...w,value:Number(BigInt(total)*BigInt(w.weight)/weight),fraction:BigInt(total)*BigInt(w.weight)%weight})).sort((a,b)=>a.fraction===b.fraction?a.id.localeCompare(b.id):a.fraction>b.fraction?-1:1);
  let rest=total-rows.reduce((a,r)=>a+r.value,0);for(const r of rows)if(rest-->0)r.value++;return Object.fromEntries(rows.map(r=>[r.id,r.value]));
}
export function promotionFor(g){return Object.hasOwn(g,'promotion')?g.promotion:g.demo?{id:'welcome',percent:10,cap:2500,expires:g.end}:null;}
export function promotionKey(g,user){const p=promotionFor(g);return p?.id==='welcome'&&(!g.season||g.season===1)?`${g.id}:${user}`:`${g.id}:${g.season}:${p?.id}:${user}`;}
export function resultFor(s,group,id){const g=s.groups.find(g=>g.id===group),e=eventFor(s,id);return {...(g?.results?.[id]||{winner:e.result,...e.scores,players:e.players,stats:e.stats}),playersExpired:e.playersExpired,detailsExpired:e.detailsExpired};}
export function pendingEvents(s){
 const ids=new Set(s.bets.filter(b=>b.status==='pending').flatMap(b=>b.legs.filter(l=>legOutcome(l,resultFor(s,b.group,l.event))===null).map(l=>l.event)));
 for(const c of s.challenges.filter(c=>c.status==='matched'))if(!resultFor(s,c.group,c.event).winner)ids.add(c.event);
 for(const p of s.pools.filter(p=>p.status==='open'&&p.entries.length))for(const id of p.events)if(!resultFor(s,p.group,id).winner)ids.add(id);
 return s.events.filter(e=>ids.has(e.id));
}
export function settlePending(s){
  for(const b of s.bets.filter(b=>b.status==='pending')){
    const results=b.legs.map(l=>legOutcome(l,resultFor(s,b.group,l.event)));
    if(results.includes('lose')){b.status='lost';b.payout=0;continue;}if(results.includes(null))continue;
    b.status=results.every(r=>r==='void')?'void':'won';b.payout=payoutCents(b.stake,b.legs.map((l,i)=>results[i]==='void'?1:l.odds),b.boostPercent??b.boost);cash(s,b.user,b.group,b.payout,'payout','Liquidação de aposta');
  }
  for(const c of s.challenges.filter(c=>['open','matched'].includes(c.status))){
    const result=resultFor(s,c.group,c.event).winner;if(!result)continue;
    if(c.status==='open'||['draw','void'].includes(result)){cash(s,c.user,c.group,c.stake,'refund','Devolução de desafio');if(c.opponent)cash(s,c.opponent,c.group,c.stake,'refund','Devolução de desafio');c.status='void';}
    else{c.winner=c.outcome===result?c.user:c.opponent;cash(s,c.winner,c.group,c.stake*2,'payout','Desafio ganho');c.status='settled';}
  }
  for(const p of s.pools.filter(p=>p.status==='open'&&p.events.every(e=>resultFor(s,p.group,e).winner))){
    const allVoid=p.events.every(e=>resultFor(s,p.group,e).winner==='void');const scores=p.entries.map(en=>({...en,score:en.picks.filter(l=>resultFor(s,p.group,l.event).winner===l.outcome).length}));const best=Math.max(0,...scores.map(en=>en.score));
    const winners=allVoid?[]:scores.filter(en=>p.format==='match'?en.score>0:en.score===best);
    if(!winners.length){for(const en of p.entries)cash(s,en.user,p.group,en.stake,'refund',p.title);p.status='void';}
    else{const payments=splitPot(p.entries.reduce((a,en)=>a+en.stake,0),winners.map(en=>({id:en.user,weight:p.format==='match'?en.stake:1})));for(const [user,amount] of Object.entries(payments))cash(s,user,p.group,amount,'payout',p.title);p.status='settled';p.payments=payments;}
  }
}
export function settle(s,eventId,input){
 const e=eventFor(s,eventId),r=normalizeResult(input,e);fail(!resultConflicts(e,r),'O resultado, marcador ou estatísticas já foram liquidados.');
 e.result=r.winner;if(r.home!==undefined)e.scores={home:r.home,away:r.away};
 for(const field of ['players','stats'])if(r[field]){e[field]??={};for(const [key,values]of Object.entries(r[field]))e[field][key]={...e[field][key],...values};}
 settlePending(s);
}
function finishCasinoCrash(s,round,record){
  if(record.payout)cash(s,round.user,round.group,record.payout,'casino-payout','Casino · crash');
  Object.assign(round,record);
}
export const needsCasinoExpiry=(s,now=Date.now())=>(s.casinoRounds||[]).some(r=>casinoCrashDue(r,now));
export function expireCasino(s,now=Date.now()){
  for(const round of s.casinoRounds||[])if(casinoCrashDue(round,now))finishCasinoCrash(s,round,resolveCasinoCrash(round,now));
}
export function recalculateGroup(s,group){
  const g=s.groups.find(g=>g.id===group);const before=Object.fromEntries(g.members.map(u=>[u,s.wallets[group][u].cash]));
  for(const u of g.members){const w=s.wallets[group][u];w.cash=g.bankroll+w.grants+s.ledger.filter(l=>l.group===group&&l.user===u&&l.kind==='demo-history').reduce((a,l)=>a+l.amount,0)+(s.casinoRounds||[]).filter(r=>r.group===group&&r.user===u&&['settled','running'].includes(r.status)).reduce((sum,r)=>sum+(r.status==='settled'?r.payout:0)-r.stake,0);}
  // Rebuild only the affected league from immutable entries, then append one adjustment per wallet.
  const other={bets:s.bets.filter(b=>b.group!==group),challenges:s.challenges.filter(b=>b.group!==group),pools:s.pools.filter(b=>b.group!==group)};
  const ledgerLength=s.ledger.length;
  s.bets=s.bets.filter(b=>b.group===group);s.challenges=s.challenges.filter(b=>b.group===group);s.pools=s.pools.filter(b=>b.group===group);
  for(const b of s.bets){s.wallets[group][b.user].cash-=b.stake;b.status='pending';b.payout=0;}
  for(const c of s.challenges){delete c.winner;if(c.cancelled||c.expired||!c.opponent&&eventFor(s,c.event).start<=Date.now()){c.status='void';continue;}s.wallets[group][c.user].cash-=c.stake;if(c.opponent)s.wallets[group][c.opponent].cash-=c.stake;c.status=c.opponent?'matched':'open';}
  for(const p of s.pools){p.status='open';delete p.payments;for(const e of p.entries)s.wallets[group][e.user].cash-=e.stake;}
  settlePending(s);s.ledger.length=ledgerLength;s.bets.push(...other.bets);s.challenges.push(...other.challenges);s.pools.push(...other.pools);
  for(const u of g.members)s.ledger.push({id:id(),group,user:u,amount:s.wallets[group][u].cash-before[u],kind:'correction',label:'Correção aprovada pela liga',at:Date.now()});
}
export function expireChallenges(s,now=Date.now()) {
  for(const c of s.challenges.filter(c=>c.status==='open'&&(eventFor(s,c.event).start<=now||s.groups.find(g=>g.id===c.group).end<=now))){cash(s,c.user,c.group,c.stake,'refund','Desafio expirado');c.status='void';c.expired=true;}
}

export function needsResultExpiry(event,now=Date.now()){
 return !event.demo&&(event.settlementDeadline||event.start+48*3600000)<=now&&(!event.result||(event.playerResultsRequired||event.statResultsRequired)&&!event.detailsExpired);
}
export function expireUnresolved(s,now=Date.now()){
  for(const e of s.events.filter(e=>needsResultExpiry(e,now))){
    if(!e.result)settle(s,e.id,'void');
    if(e.playerResultsRequired||e.statResultsRequired){e.detailsExpired=true;if(e.playerResultsRequired)e.playersExpired=true;}
  }
  settlePending(s);
}
