import {settle} from './engine.js';
import {normalizeResult} from '../public/markets.js';
import {fetchPropLine} from './propline.js';
import {COMPETITION_NAMES,competitionName} from '../public/competitions.js';
const SPORTS=['football','basketball','tennis'];
// Cup scores may include extra time; enable them only through a feed with explicit regulation scores.
export const ODDS_LEAGUES=['soccer_portugal_primeira_liga','soccer_epl','soccer_spain_la_liga','soccer_germany_bundesliga','soccer_italy_serie_a','soccer_france_ligue_one','basketball_nba','basketball_euroleague'];
const assert=(ok,msg)=>{if(!ok)throw new Error(msg);};
export function normalizeFeed(raw){
  assert(Array.isArray(raw.coverage)&&raw.coverage.every(s=>SPORTS.includes(s))&&Array.isArray(raw.events)&&Array.isArray(raw.results),'Formato do fornecedor inválido.');
  assert(raw.events.length<=2000&&raw.results.length<=2000,'Resposta do fornecedor demasiado grande.');
  const seen=new Set();const events=raw.events.map(e=>{
    assert(typeof e.id==='string'&&/^[A-Za-z0-9:_.-]{1,150}$/.test(e.id)&&!seen.has(e.id)&&SPORTS.includes(e.sport)&&raw.coverage.includes(e.sport),'Identificador ou cobertura inválida.');seen.add(e.id);
    if(e.sport==='tennis')assert(Object.keys(e.outcomes||{}).every(k=>['home','away'].includes(k)),'O feed de ténis usa apenas vencedor do encontro.');
    for(const key of ['home','away','league'])assert(typeof e[key]==='string'&&e[key].length>0&&e[key].length<=100,'Equipa ou competição inválida.');
    assert(Number.isSafeInteger(e.start)&&Number.isSafeInteger(e.updated)&&e.updated<=Date.now()+60000,'Data de jogo inválida.');
    assert(e.outcomes&&Object.keys(e.outcomes).length<=100&&['home','away'].every(k=>Object.hasOwn(e.outcomes,k)),'Mercado vencedor em falta.');
    const outcomes={},marketInfo={};for(const [key,value] of Object.entries(e.outcomes)){
      assert(/^[a-zA-Z0-9:_.-]{1,80}$/.test(key)&&typeof value==='number'&&Number.isFinite(value)&&value>1&&value<=1000,'Odd inválida.');outcomes[key]=value;
      if(!['home','away','draw'].includes(key)){const m=e.marketInfo?.[key];assert(m&&['total','spread'].includes(m.kind)&&Number.isFinite(m.point)&&Number.isInteger(m.point*2)&&Math.abs(m.point)<=10000&&(m.kind==='total'?['over','under']:['home','away']).includes(m.side),'Linha de mercado inválida.');marketInfo[key]={kind:m.kind,point:m.point,side:m.side};}
    }
    return {id:e.id,sport:e.sport,league:competitionName(e.league),home:e.home,away:e.away,start:e.start,updated:e.updated,outcomes,marketInfo,providerSport:Object.hasOwn(COMPETITION_NAMES,e.providerSport)?e.providerSport:undefined,homeCode:e.home.slice(0,3).toUpperCase(),awayCode:e.away.slice(0,3).toUpperCase(),homeColor:'blue',awayColor:'coral',result:null,demo:false};
  });
  const results=raw.results.map(r=>{assert(typeof r.event==='string'&&/^[A-Za-z0-9:_.-]{1,150}$/.test(r.event),'Resultado sem jogo.');return {event:r.event,winner:r.winner,...r.home!==undefined?{home:r.home,away:r.away}:{}};});
  return {events,results,coverage:raw.coverage};
}
export function normalizeOdds(rows,scores){
  assert(Array.isArray(rows)&&Array.isArray(scores),'Resposta de odds inválida.');const events=[],results=[];
  for(const row of rows){
    assert(ODDS_LEAGUES.includes(row.sport_key),'Esta competição não tem liquidação suportada.');const sport=row.sport_key.startsWith('soccer')?'football':'basketball';
    const book=row.bookmakers?.find(b=>b.markets?.some(m=>m.key==='h2h'));if(!book)continue;
    const outcomes={},marketInfo={};
    for(const market of book.markets){for(const o of market.outcomes||[]){
      if(market.key==='h2h'){const k=o.name===row.home_team?'home':o.name===row.away_team?'away':o.name==='Draw'?'draw':null;if(k)outcomes[k]=o.price;}
      if(market.key==='totals'&&Number.isInteger(o.point*2)&&['Over','Under'].includes(o.name)){const side=o.name.toLowerCase(),k=`total:${side}:${o.point}`;outcomes[k]=o.price;marketInfo[k]={kind:'total',side,point:o.point};}
      if(market.key==='spreads'&&Number.isInteger(o.point*2)&&[row.home_team,row.away_team].includes(o.name)){const side=o.name===row.home_team?'home':'away',k=`spread:${side}:${o.point}`;outcomes[k]=o.price;marketInfo[k]={kind:'spread',side,point:o.point};}
    }}
    events.push({id:'odds:'+row.id,providerSport:row.sport_key,sport,league:row.sport_title||row.sport_key,home:row.home_team,away:row.away_team,start:Date.parse(row.commence_time),updated:Date.parse(book.last_update||row.commence_time),outcomes,marketInfo});
  }
  for(const r of scores.filter(r=>r.completed&&r.scores?.length===2)){const home=Number(r.scores.find(s=>s.name===r.home_team)?.score),away=Number(r.scores.find(s=>s.name===r.away_team)?.score);if(Number.isSafeInteger(home)&&Number.isSafeInteger(away))results.push({event:'odds:'+r.id,winner:home>away?'home':home<away?'away':'draw',home,away});}
  return normalizeFeed({coverage:[...new Set(events.map(e=>e.sport))],events,results});
}
export function mergeFeed(s,batch){
  for(const id of batch.invalidated||[]){const e=s.events.find(e=>e.id===id&&!e.demo);if(e)e.updated=0;}
  for(const e of batch.events){const old=s.events.find(x=>x.id===e.id);assert(!old?.demo,'O fornecedor tentou substituir um jogo de demonstração.');if(old){const {result,scores}=old;Object.assign(old,e,{result,scores});}else s.events.push(e);}
  for(const r of batch.results){const e=s.events.find(e=>e.id===r.event&&!e.demo);if(!e)continue;const result=normalizeResult(r,e);const scoreRequired=Object.keys(e.marketInfo||{}).length>0||s.bets.some(b=>b.status==='pending'&&b.legs.some(l=>l.event===e.id&&l.market));assert(result.winner==='void'||result.home!==undefined||!scoreRequired,'O fornecedor não enviou o marcador necessário.');if(!e.result)settle(s,e.id,result);else if(e.result===result.winner&&result.home!==undefined&&!e.scores)settle(s,e.id,result);else if(e.result!==result.winner||(result.home!==undefined&&e.scores&&(result.home!==e.scores.home||result.away!==e.scores.away))){s.feed.corrections??=[];if(!s.feed.corrections.some(x=>x.event===e.id&&x.winner===result.winner&&x.home===result.home&&x.away===result.away))s.feed.corrections.push({...result,event:e.id,at:Date.now()});}}
  Object.assign(s.feed,{configured:true,updated:Date.now(),coverage:[...new Set([...(s.feed.coverage||[]),...batch.coverage])],oddsPaused:!!batch.oddsPaused,error:batch.error||null});
}
async function readJson(url,headers){const r=await fetch(url,{headers,signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error('Fornecedor indisponível ou cobertura não suportada.');const text=await r.text();assert(Buffer.byteLength(text)<=3000000,'Resposta demasiado grande.');return JSON.parse(text);}
export async function fetchBatch(config,usage,pending=[]){
  if(config.url){const u=new URL(config.url);assert(u.protocol==='https:','O feed deve usar HTTPS.');return normalizeFeed(await readJson(u,{Authorization:`Bearer ${config.token||''}`}));}
  if(config.provider==='propline'){
    const legacy=pending.filter(e=>e.id?.startsWith('odds:'));
    assert(!legacy.length||config.key,'Mantém ODDS_API_KEY até liquidar as apostas anteriores.');
    let old,legacyError;try{if(legacy.length)old=await fetchBatch({...config,provider:'odds-api',resultsOnly:true},usage,legacy);}catch{legacyError='Resultados antigos indisponíveis no fornecedor original.';}
    let raw,validated;try{raw=await fetchPropLine({...config,pendingEvents:pending},usage);validated=normalizeFeed(raw);}catch(error){if(old?.results.length)return {...old,oddsPaused:true,error:'PropLine indisponível; resultados anteriores atualizados.'};throw error;}
    const batch={...raw,...validated};
    if(legacyError)batch.error=legacyError;
    batch.events=batch.events.map((e,i)=>({...e,provider:'propline',providerEventId:raw.events[i].providerEventId,providerHomeId:raw.events[i].providerHomeId,providerAwayId:raw.events[i].providerAwayId,providerHomeKey:raw.events[i].providerHomeKey,providerAwayKey:raw.events[i].providerAwayKey}));
    if(old)batch.results.push(...old.results);
    return batch;
  }
  assert(!pending.some(e=>e.id?.startsWith('propline:')),'Liquida as apostas PropLine antes de trocar de fornecedor.');
  assert(config.key,'Fornecedor não configurado.');const leagues=config.leagues||['soccer_portugal_primeira_liga','basketball_nba'];assert(leagues.every(l=>ODDS_LEAGUES.includes(l)),'Competição sem resultados suportados.');
  const month=new Date().toISOString().slice(0,7);if(usage.month!==month)Object.assign(usage,{month,used:0,oddsUsed:0,scoreAt:{},verified:[]});
  usage.oddsUsed??=usage.used||0;usage.scoreAt??={};usage.verified??=[];
  const batch={events:[],results:[],coverage:[],oddsPaused:false};const oddsBudget=Math.floor(config.budget*.6);
  const start=usage.cursor||0;const ordered=leagues.map((_,i)=>leagues[(start+i)%leagues.length]);let processed=0;
  for(const league of ordered){
    if(config.deadline&&Date.now()+20000>config.deadline)break;processed++;usage.cursor=(start+processed)%leagues.length;
    const base=`https://api.the-odds-api.com/v4/sports/${league}`,headers={'x-api-key':config.key};
    const needOdds=!config.resultsOnly&&usage.oddsUsed+3<=oddsBudget&&usage.used+5<=config.budget;
    const needsResult=pending.some(e=>e.providerSport===league&&e.start+2*3600000<=Date.now());
    const needScores=(needOdds&&!usage.verified.includes(league)||needsResult&&Date.now()-(usage.scoreAt[league]||0)>=3600000)&&usage.used+2<=config.budget;
    let scores=[];if(needScores){usage.used+=2;await config.reserve?.(usage);scores=await readJson(base+'/scores/?daysFrom=3',headers);usage.scoreAt[league]=Date.now();if(!usage.verified.includes(league))usage.verified.push(league);}
    let rows=[];if(needOdds&&usage.verified.includes(league)){usage.used+=3;usage.oddsUsed+=3;await config.reserve?.(usage);rows=await readJson(base+'/odds/?regions=eu&markets=h2h,totals,spreads&oddsFormat=decimal',headers);}else batch.oddsPaused=true;
    const b=normalizeOdds(rows,scores);batch.events.push(...b.events);batch.results.push(...b.results);if(usage.verified.includes(league))batch.coverage.push(league.startsWith('soccer')?'football':'basketball');
  }
  batch.coverage=[...new Set(batch.coverage)];return batch;
}
