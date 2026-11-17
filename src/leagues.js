import { randomBytes, randomUUID } from 'node:crypto';
import { snapshot, expireChallenges, expireCasino } from './engine.js';
import {supportsBetting} from '../public/markets.js';
import {accountForId,activeMembers} from './accounts.js';
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
const token=()=>randomBytes(32).toString('base64url');
export const publicUser=u=>({id:u.id,name:u.name,initials:u.initials,color:u.color,title:u.title||'',joined:u.joined});
export function upgradeState(s){
  s.awards??=[];s.audit??=[];s.casinoRounds??=[];s.version=2;
  for(const g of s.groups){g.season??=1;g.history??=[];g.results??={};g.inviteExpires??=Date.now()+7*86400000;g.promotion??=g.demo?{id:'welcome',percent:10,cap:2500,expires:g.end}:null;}
  for(const event of s.events.filter(e=>e.demo&&supportsBetting(e))){event.marketInfo??={};const line=event.sport==='football'?2.5:215.5;for(const side of ['over','under']){const key=`total:${side}:${line}`;event.outcomes[key]??=1.9;event.marketInfo[key]??={kind:'total',side,point:line};}}
  for(const event of s.events.filter(e=>e.demo&&e.sport==='football')){
    const examples=[['btts:yes',1.85,{kind:'btts',side:'yes'}],['btts:no',1.95,{kind:'btts',side:'no'}],['double_chance:home_draw',1.42,{kind:'double_chance',side:'home_draw'}],['double_chance:away_draw',1.62,{kind:'double_chance',side:'away_draw'}],['double_chance:home_away',1.35,{kind:'double_chance',side:'home_away'}],['draw_no_bet:home',1.7,{kind:'draw_no_bet',side:'home'}],['draw_no_bet:away',2.05,{kind:'draw_no_bet',side:'away'}],['correct_score:2:1',8.5,{kind:'correct_score',home:2,away:1}]];
    for(const direction of ['under','over'])examples.push([`team_total:home:${direction}:1.5`,1.9,{kind:'team_total',side:'home',direction,point:1.5}]);
    for(const [stat,side,point]of [['corners','total',9.5],['corners','home',4.5],['shots','total',24.5],['shots_on_target','home',4.5]])for(const direction of ['under','over'])examples.push([`stat_total:${stat}:${side}:${direction}:${point}`,1.9,{kind:'stat_total',stat,side,direction,point}]);
    // Explicit local demonstration identities; never presented as real provider players or quotes.
    for(const [id,name]of [['900000001','Avançado da casa'],['900000002','Avançado visitante']])for(const point of [.5,1.5])examples.push([`player:espn:${id}:goals:over:${point}`,point===.5?2.3:6.5,{kind:'player',stat:'goals',playerId:'espn:'+id,playerName:name,point,direction:'over'}]);
    for(const [key,value,market]of examples){event.outcomes[key]??=value;event.marketInfo[key]??=market;}
  }
  return s;
}
function rules(c){
  const name=String(c.name||'').trim();assert(name.length>=3&&name.length<=60,'O nome da liga deve ter entre 3 e 60 caracteres.');
  for(const [key,min,max] of [['bankroll',100,100000000],['days',1,365],['rescueAmount',0,100000000],['rescueCount',0,20],['rescueThreshold',0,100000000]])assert(Number.isSafeInteger(c[key])&&c[key]>=min&&c[key]<=max,`Regra inválida: ${key}.`);
  return {name,bankroll:c.bankroll,days:c.days,rescueAmount:c.rescueAmount,rescueCount:c.rescueCount,rescueThreshold:c.rescueThreshold};
}
export function ownGroup(s,user,id){accountForId(s,user);const g=s.groups.find(g=>g.id===id);assert(g?.host===user,'Só o anfitrião pode realizar esta operação.');return g;}
export function createGroup(s,user,c){
  accountForId(s,user);const r=rules(c),now=Date.now();
  const g={...r,id:randomUUID(),host:user,members:[user],start:now,end:now+r.days*86400000,season:1,history:[],results:{},demo:!!c.demo,promotion:null,invite:token(),inviteExpires:now+7*86400000};
  s.groups.push(g);s.wallets[g.id]={[user]:{cash:r.bankroll,grants:0,rescues:0}};return g;
}
export function joinGroup(s,user,invite){
  assert(typeof invite==='string'&&invite.length<=100,'Convite inválido.');const g=s.groups.find(g=>g.invite===invite);assert(g&&g.inviteExpires>Date.now(),'Convite expirado ou revogado.');accountForId(s,user);
  assert(g.end>Date.now()&&!g.closed,'Esta época terminou. Pede ao anfitrião para abrir a próxima.');
  if(!g.members.includes(user)){assert(activeMembers(s,g).length<100,'A liga atingiu o limite de 100 membros.');g.members.push(user);s.wallets[g.id][user]={cash:g.bankroll,grants:0,rescues:0};s.audit.push({id:randomUUID(),group:g.id,user,kind:'join',at:Date.now()});}return g;
}
export function rotateInvite(s,user,id){const g=ownGroup(s,user,id);g.invite=token();g.inviteExpires=Date.now()+7*86400000;return g;}
export function startNextSeason(s,user,id,c){
  const g=ownGroup(s,user,id);assert(g.end<=Date.now(),'A época ainda está a decorrer.');rules(c);expireChallenges(s);expireCasino(s);
  const current=snapshot(s,user,id);assert(!(s.casinoRounds||[]).some(r=>r.group===id&&r.status==='running')&&current.ranking.every(u=>u.reserved===0)&&!s.bets.some(b=>b.group===id&&b.status==='pending')&&!s.challenges.some(c=>c.group===id&&['open','matched'].includes(c.status))&&!s.pools.some(p=>p.group===id&&p.status==='open'&&p.entries.length),'Existem entradas ou apostas por liquidar.');
  assert(!s.votes.some(v=>v.group===id&&v.kind==='correction'&&v.status==='pending'&&v.expires>Date.now()),'Existe uma correção em votação.');
  const history={season:g.season,name:g.name,start:g.start,end:g.end,bankroll:g.bankroll,ranking:current.ranking,bets:s.bets.filter(b=>b.group===id),challenges:s.challenges.filter(c=>c.group===id),pools:s.pools.filter(p=>p.group===id),ledger:s.ledger.filter(l=>l.group===id),votes:current.votes,results:g.results,casinoRounds:(s.casinoRounds||[]).filter(r=>r.group===id).map(r=>({...r,...r.status==='prepared'?{status:'expired'}:{}}))};
  g.history.push(history);const top=current.ranking[0]?.profit;
  for(const [index,row] of current.ranking.entries())if(index<3||row.profit===top)s.awards.push({id:randomUUID(),group:id,season:g.season,user:row.id,title:row.profit===top?'Campeão da época':`Top ${index+1}`,profit:row.profit,at:Date.now()});
  for(const key of ['bets','challenges','pools','ledger','votes','casinoRounds'])s[key]=(s[key]||[]).filter(row=>row.group!==id);
  const r=rules(c);Object.assign(g,r,{season:g.season+1,start:Date.now(),end:Date.now()+r.days*86400000,results:{},promotion:null,closed:false});
  g.members=activeMembers(s,g);
  s.wallets[id]=Object.fromEntries(g.members.map(u=>[u,{cash:g.bankroll,grants:0,rescues:0}]));
  s.audit.push({id:randomUUID(),group:id,user,kind:'new-season',season:g.season,at:Date.now()});return g;
}
export function saveProfile(s,user,c){
  const u=accountForId(s,user);const name=String(c.name||'').trim();assert(name.length>=2&&name.length<=40,'O nome deve ter entre 2 e 40 caracteres.');
  assert(['lime','coral','blue','mint','gold','rose','silver'].includes(c.color),'Cor inválida.');
  if(c.title)assert(s.awards.some(a=>a.user===user&&a.title===c.title),'Título não conquistado.');
  Object.assign(u,{name,initials:(name.includes(' ')?name.split(/\s+/).map(v=>[...v][0]).join('').slice(0,2):[...name].slice(0,2).join('')).toUpperCase(),color:c.color,title:c.title||''});return publicUser(u);
}
