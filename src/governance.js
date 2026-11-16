import {randomUUID} from 'node:crypto';
import {normalizeResult,legOutcome} from '../public/markets.js';
import {recalculateGroup} from './engine.js';
import {activeMembers} from './accounts.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
function addVote(s,user,c,kind,eligible,payload){const v={id:randomUUID(),group:c.group,user,kind,eligible,yes:eligible.includes(user)?[user]:[],expires:Date.now()+48*3600000,status:'pending',...payload};s.votes.push(v);if(v.yes.length>v.eligible.length/2)approve(s,v);return v;}
function approve(s,v){const g=s.groups.find(g=>g.id===v.group);if(v.kind==='promotion')g.promotion={...v.promotion,expires:Math.min(g.end,Date.now()+v.promotion.hours*3600000)};else{g.results??={};g.results[v.event]=v.result;recalculateGroup(s,g.id);}v.status='approved';(s.audit??=[]).push({id:randomUUID(),group:g.id,user:v.user,kind:v.kind,vote:v.id,at:Date.now()});}
export function proposePromotion(s,user,c){const g=s.groups.find(g=>g.id===c.group);assert(g.host===user,'Só o anfitrião pode propor um boost.');const p=c.promotion;assert(p&&Number.isInteger(p.percent)&&p.percent>=1&&p.percent<=50&&Number.isSafeInteger(p.cap)&&p.cap>0&&p.cap<=g.bankroll&&Number.isSafeInteger(p.hours)&&p.hours>=1&&p.hours<=168,'Boost inválido.');assert(g.end>Date.now(),'A época terminou.');return addVote(s,user,c,'promotion',activeMembers(s,g),{promotion:{id:randomUUID(),percent:p.percent,cap:p.cap,hours:p.hours,expires:Math.min(g.end,Date.now()+p.hours*3600000)}});}
export function proposeCorrection(s,user,c){
  const g=s.groups.find(g=>g.id===c.group),event=s.events.find(e=>e.id===c.event);assert(event?.result,'Só podes contestar um resultado já liquidado.');assert(Boolean(event.demo)===Boolean(g.demo),'Jogo inválido para esta liga.');
  const reason=String(c.reason||'').trim();assert(reason.length>=10&&reason.length<=1000,'Explica a correção em 10 a 1000 caracteres.');
  assert(!s.votes.some(v=>v.group===g.id&&v.event===c.event&&v.kind==='correction'&&v.status==='pending'&&v.expires>Date.now()),'Já existe uma correção em votação.');
  const affected=new Set(s.bets.filter(b=>b.group===g.id&&b.legs.some(l=>l.event===c.event)).map(b=>b.user));
  for(const v of s.challenges.filter(v=>v.group===g.id&&v.event===c.event)){affected.add(v.user);if(v.opponent)affected.add(v.opponent);}
  for(const p of s.pools.filter(p=>p.group===g.id&&p.events.includes(c.event)))for(const e of p.entries)affected.add(e.user);
  assert(affected.size>0,'Não há apostas desta época para corrigir.');const result=normalizeResult(c.result,event);
  const scoreMarket=s.bets.some(b=>b.group===g.id&&b.legs.some(l=>l.event===c.event&&l.market));
  assert(result.winner==='void'||!scoreMarket||result.home!==undefined,'Esta correção precisa do marcador para liquidar totais e handicaps.');
  const detailLegs=s.bets.filter(b=>b.group===g.id).flatMap(b=>b.legs.filter(l=>l.event===c.event&&['player','stat_total'].includes(l.market?.kind)));
  assert(result.winner==='void'||detailLegs.every(l=>legOutcome(l,result)!==null),'A correção precisa da participação dos jogadores e das estatísticas com seleções aceites.');
  return addVote(s,user,c,'correction',activeMembers(s,g).filter(u=>!affected.has(u)),{event:c.event,result,reason});
}
export function governanceVote(s,user,c){const v=s.votes.find(v=>v.id===c.id&&v.group===c.group);assert(v?.status==='pending'&&v.expires>Date.now()&&v.eligible.includes(user),'Não és elegível ou a votação terminou.');assert(!v.yes.includes(user),'Já aprovaste esta proposta.');if(v.kind==='promotion')assert(s.groups.find(g=>g.id===c.group).end>Date.now(),'A época terminou.');v.yes.push(user);if(v.yes.length>v.eligible.length/2)approve(s,v);return v;}
