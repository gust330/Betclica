import {settle} from './engine.js';
import {normalizeResult,normalizeMarket,filterMarketQuotes,resultConflicts} from '../public/markets.js';
import {fetchKalshi,sameTennisContract} from './kalshi-feed.js';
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
    assert(e.quoteUpdated===undefined||e.quoteUpdated&&typeof e.quoteUpdated==='object'&&!Array.isArray(e.quoteUpdated)&&Object.keys(e.quoteUpdated).length<=100&&Object.keys(e.quoteUpdated).every(key=>Object.hasOwn(e.outcomes,key)),'Datas de cotações inválidas.');
    const outcomes={},marketInfo={},quoteUpdated={};for(const [key,value] of Object.entries(e.outcomes)){
      assert(/^[a-zA-Z0-9:_.-]{1,80}$/.test(key)&&typeof value==='number'&&Number.isFinite(value)&&value>1&&value<=1000,'Odd inválida.');outcomes[key]=value;
      const timestamp=e.quoteUpdated?.[key]??e.updated;assert(Number.isSafeInteger(timestamp)&&timestamp>=0&&timestamp<=Date.now()+60000,'Data de cotação inválida.');quoteUpdated[key]=timestamp;
      if(!['home','away','draw'].includes(key))marketInfo[key]=normalizeMarket(e.marketInfo?.[key],e.sport);
    }
    return {id:e.id,sport:e.sport,league:competitionName(e.league),home:e.home,away:e.away,start:e.start,updated:e.updated,outcomes,marketInfo,quoteUpdated,providerSport:Object.hasOwn(COMPETITION_NAMES,e.providerSport)?e.providerSport:undefined,homeCode:e.home.slice(0,3).toUpperCase(),awayCode:e.away.slice(0,3).toUpperCase(),homeColor:'blue',awayColor:'coral',result:null,demo:false};
  });
  const results=raw.results.map(r=>{assert(typeof r.event==='string'&&/^[A-Za-z0-9:_.-]{1,150}$/.test(r.event),'Resultado sem jogo.');return {event:r.event,winner:r.winner,...r.home!==undefined?{home:r.home,away:r.away}:{},...r.players!==undefined?{players:r.players}:{},...r.stats!==undefined?{stats:r.stats}:{}};});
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
  for(const id of batch.invalidated||[]){const e=s.events.find(e=>e.id===id&&!e.demo);if(e){e.updated=0;e.quoteUpdated={};if(e.provider==='kalshi')e.preflightAt=0;}}
  for(const e of batch.events){const old=s.events.find(x=>x.id===e.id);assert(!old?.demo,'O fornecedor tentou substituir um jogo de demonstração.');if(old?.provider==='kalshi'&&!sameTennisContract(old,e)){old.updated=0;old.quoteUpdated={};old.preflightAt=0;continue;}if(old){const {result,scores}=old;Object.assign(old,e,{result,scores,...e.provider==='kalshi'?{preflightAt:e.preflightAt||0}:{}});}else s.events.push(e);}
  for(const r of batch.results){
   const e=s.events.find(e=>e.id===r.event&&!e.demo);if(!e)continue;const result=normalizeResult(r,e);
   const scoreRequired=Object.keys(e.marketInfo||{}).length>0||s.bets.some(b=>b.status==='pending'&&b.legs.some(l=>l.event===e.id&&l.market));assert(result.winner==='void'||result.home!==undefined||!scoreRequired,'O fornecedor não enviou o marcador necessário.');
   const changed=resultConflicts(e,result);
   if(changed){s.feed.corrections??=[];const signature=JSON.stringify(result);if(!s.feed.corrections.some(x=>x.event===e.id&&x.signature===signature))s.feed.corrections.push({...result,event:e.id,at:Date.now(),signature});}
   else settle(s,e.id,result);
  }
  Object.assign(s.feed,{configured:true,updated:Date.now(),coverage:[...new Set([...(s.feed.coverage||[]),...batch.coverage])],oddsPaused:!!batch.oddsPaused,error:batch.error||null,...Object.hasOwn(batch,'marketCoverage')?{marketCoverage:batch.marketCoverage}:{}});
}
async function readJson(url,headers){const r=await fetch(url,{headers,signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error('Fornecedor indisponível ou cobertura não suportada.');const text=await r.text();assert(Buffer.byteLength(text)<=3000000,'Resposta demasiado grande.');return JSON.parse(text);}
function normalizedPropLineBatch(raw,config){
 const batch={...raw,...normalizeFeed(raw)};
 batch.events=batch.events.map((e,i)=>({...filterMarketQuotes(e,config.extendedMarkets),provider:'propline',providerBook:raw.events[i].providerBook,providerEventId:raw.events[i].providerEventId,providerEspnEventId:raw.events[i].providerEspnEventId,providerHomeId:raw.events[i].providerHomeId,providerAwayId:raw.events[i].providerAwayId,providerHomeKey:raw.events[i].providerHomeKey,providerAwayKey:raw.events[i].providerAwayKey}));
 return batch;
}
async function fetchPrimaryBatch(config,usage,pending=[]){
  if(config.url){const u=new URL(config.url);assert(u.protocol==='https:','O feed deve usar HTTPS.');const batch=normalizeFeed(await readJson(u,{Authorization:`Bearer ${config.token||''}`}));batch.events=batch.events.map(e=>filterMarketQuotes(e,config.extendedMarkets));return {...batch,marketCoverage:null};}
  if(config.provider==='propline'){
    const legacy=pending.filter(e=>e.id?.startsWith('odds:'));
    assert(!legacy.length||config.key,'Mantém ODDS_API_KEY até liquidar as apostas anteriores.');
    let old,legacyError;try{if(legacy.length)old=await fetchPrimaryBatch({...config,provider:'odds-api',resultsOnly:true},usage,legacy);}catch{legacyError='Resultados antigos indisponíveis no fornecedor original.';}
    let batch;try{
     const onPrimary=config.onPrimary?async raw=>{const primary=normalizedPropLineBatch(raw,config);if(old)primary.results.push(...old.results);await config.onPrimary(primary);}:undefined;
     batch=normalizedPropLineBatch(await fetchPropLine({...config,pendingEvents:pending,onPrimary},usage),config);
    }catch(error){if(old?.results.length)return {...old,oddsPaused:true,error:'PropLine indisponível; resultados anteriores atualizados.'};throw error;}
    if(legacyError)batch.error=legacyError;
    if(old)batch.results.push(...old.results);
    return batch;
  }
  assert(!pending.some(e=>e.id?.startsWith('propline:')),'Liquida as apostas PropLine antes de trocar de fornecedor.');
  assert(config.key,'Fornecedor não configurado.');const leagues=config.leagues||['soccer_portugal_primeira_liga','basketball_nba'];
  assert(leagues.length>0&&leagues.every(l=>ODDS_LEAGUES.includes(l))&&pending.every(e=>ODDS_LEAGUES.includes(e.providerSport)),'Competição sem resultados suportados.');
  assert(Number.isSafeInteger(config.budget)&&config.budget>=2,'Orçamento Odds API inválido.');
  const month=new Date().toISOString().slice(0,7);if(usage.month!==month)Object.assign(usage,{month,used:0,oddsUsed:0,scoreAt:{},verified:[]});
  usage.oddsUsed??=usage.used||0;usage.scoreAt??={};usage.verified??=[];
  const batch={events:[],results:[],coverage:[],invalidated:[],oddsPaused:false},oddsBudget=Math.floor(config.budget*.6);
  const available=cost=>usage.used+cost<=config.budget&&!(config.deadline&&Date.now()+20000>config.deadline);
  const known=config.knownEvents||pending;let successful=0;
  function failed(){batch.error='Fornecedor parcialmente indisponível; resultados recebidos preservados.';batch.oddsPaused=true;}
  async function readScores(league){
    if(!available(2))return;
    usage.used+=2;usage.scoreAt[league]=Date.now();await config.reserve?.(usage);
    try{
      const scores=await readJson(`https://api.the-odds-api.com/v4/sports/${league}/scores/?daysFrom=3`,{'x-api-key':config.key});
      const b=normalizeOdds([],scores);batch.results.push(...b.results);successful++;
      if(!usage.verified.includes(league))usage.verified.push(league);
    }catch{failed();}
  }
  for(const league of new Set(pending.filter(e=>e.start+2*3600000<=Date.now()).map(e=>e.providerSport)))if(Date.now()-(usage.scoreAt[league]||0)>=3600000)await readScores(league);
  const start=(usage.cursor||0)%leagues.length,ordered=leagues.map((_,i)=>leagues[(start+i)%leagues.length]);
  if(!config.resultsOnly)for(const league of ordered){if(!usage.verified.includes(league)&&usage.oddsUsed+3<=oddsBudget&&available(5))await readScores(league);}
  if(!config.resultsOnly)for(const [index,league] of ordered.entries()){
    if(usage.oddsUsed+3>oddsBudget||!available(3)){batch.oddsPaused=true;break;}
    usage.cursor=(start+index+1)%leagues.length;
    if(!usage.verified.includes(league)){batch.oddsPaused=true;continue;}
    usage.used+=3;usage.oddsUsed+=3;await config.reserve?.(usage);
    try{
      const rows=await readJson(`https://api.the-odds-api.com/v4/sports/${league}/odds/?regions=eu&markets=h2h,totals,spreads&oddsFormat=decimal`,{'x-api-key':config.key});
      const b=normalizeOdds(rows,[]);batch.events.push(...b.events);successful++;
      batch.invalidated.push(...known.filter(e=>e.providerSport===league&&e.id?.startsWith('odds:')&&!b.events.some(row=>row.id===e.id)).map(e=>e.id));
    }catch{failed();}
  }
  if(batch.error&&!successful)throw new Error(batch.error);
  batch.coverage=[...new Set(leagues.filter(l=>usage.verified.includes(l)).map(l=>l.startsWith('soccer')?'football':'basketball'))];return {...batch,marketCoverage:null};
}

export async function fetchBatch(config,usage,pending=[]){
 const native=pending.filter(e=>e.provider==='kalshi'),primary=pending.filter(e=>e.provider!=='kalshi');
 if(config.proplineFocus)return fetchPrimaryBatch(config,usage,primary);
 if(!config.kalshi&&!native.length)return fetchPrimaryBatch(config,usage,primary);
 const batch={events:[],results:[],coverage:[],invalidated:[],oddsPaused:false},errors=[];
 try{
  const raw=await fetchKalshi({...config,deadline:Math.min(config.deadline||Infinity,Date.now()+15000)},usage,native),validated=normalizeFeed(raw);
  batch.events.push(...validated.events.map((e,i)=>({...e,...raw.events[i],marketInfo:{},demo:false,result:null,homeCode:e.homeCode,awayCode:e.awayCode,homeColor:e.homeColor,awayColor:e.awayColor})));
  batch.results.push(...raw.results);batch.invalidated.push(...raw.invalidated);batch.coverage.push(...raw.coverage);batch.oddsPaused=raw.oddsPaused;if(raw.error)errors.push(raw.error);
 }catch{errors.push('Fonte de ténis indisponível.');}
 if(config.url||config.proplineKey||config.key||primary.length)try{
  const other=await fetchPrimaryBatch({...config,knownEvents:config.knownEvents?.filter(e=>e.provider!=='kalshi')},usage,primary);
  for(const key of ['events','results','coverage','invalidated'])batch[key].push(...other[key]||[]);batch.oddsPaused||=other.oddsPaused;if(other.error)errors.push(other.error);
  if(Object.hasOwn(other,'marketCoverage'))batch.marketCoverage=other.marketCoverage;
 }catch{errors.push('Fornecedor de futebol/basquetebol indisponível.');}
 batch.coverage=[...new Set(batch.coverage)];if(errors.length){batch.error=errors.join(' ');batch.oddsPaused=true;}return batch;
}
