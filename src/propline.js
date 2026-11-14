import {COMPETITION_NAMES,CUP_SOURCES,canonicalCompetition,competitionName} from '../public/competitions.js';
import {readRegulationScore} from './regulation.js';
const LEAGUES=Object.keys(COMPETITION_NAMES);
const check=(ok,message)=>{if(!ok)throw new Error(message);};
function decimal(price){check(typeof price==='number'&&Number.isFinite(price)&&Math.abs(price)>=100,'Preço PropLine inválido.');return price>0?1+price/100:1+100/-price;}
const namespace=(sport,id)=>`propline:${sport}:${id}`;
export function normalizePropLine(rows,scores,league,known=[],book='betclic_pt',regulationScores={}){
 check(LEAGUES.includes(league)&&Array.isArray(rows)&&Array.isArray(scores)&&rows.length<=2000&&scores.length<=2000,'Resposta PropLine inválida.');
 const sport=league.startsWith('soccer_')?'football':'basketball',events=[],results=[];
 function targets(row){check((typeof row.id==='string'||Number.isSafeInteger(row.id))&&Array.isArray(row.merged_from_event_ids||[]),'Identificador PropLine inválido.');const ids=[String(row.id),...(row.merged_from_event_ids||[]).map(String)];check(ids.every(id=>/^[A-Za-z0-9_.-]{1,100}$/.test(id)),'Identificador PropLine inválido.');const found=known.filter(e=>e.providerSport===league&&ids.includes(e.providerEventId));return found.length?found:[null];}
 function orientation(row,old){if(!old)return false;if(old.providerHomeId&&old.providerAwayId&&row.home_team_id&&row.away_team_id){if(old.providerHomeId===row.home_team_id&&old.providerAwayId===row.away_team_id)return false;if(old.providerHomeId===row.away_team_id&&old.providerAwayId===row.home_team_id)return true;}if(old.providerHomeKey&&old.providerAwayKey&&row.home_team_key&&row.away_team_key){if(old.providerHomeKey===row.home_team_key&&old.providerAwayKey===row.away_team_key)return false;if(old.providerHomeKey===row.away_team_key&&old.providerAwayKey===row.home_team_key)return true;}if(old.home===row.home_team&&old.away===row.away_team)return false;if(old.home===row.away_team&&old.away===row.home_team)return true;return null;}
 for(const row of rows){
  if(row.live||row.status&&row.status!=='upcoming')continue;
  const markets=row.bookmakers?.find(b=>b.key===book)?.markets?.filter(m=>m.period==null&&m.team==null&&m.suspended_at==null&&(!m.line_type||m.line_type==='main')&&['h2h','spreads','totals'].includes(m.key))||[];
  if(!markets.some(m=>m.key==='h2h'))continue;
  for(const old of targets(row)){
   const flip=orientation(row,old);if(flip===null)continue;const outcomes={},marketInfo={},timestamps=[];
   for(const market of markets){
    timestamps.push(Date.parse(market.last_update));
    for(const [index,o] of (market.outcomes||[]).entries()){
     if(market.key==='h2h'){if(index>2)continue;const side=index===2?'draw':(index===0)!==flip?'home':'away';if(side==='draw'&&sport!=='football')continue;outcomes[side]=decimal(o.price);}
     else if(Number.isFinite(o.point)&&Number.isInteger(o.point*2)){
      const side=market.key==='totals'?o.name==='Over'?'over':o.name==='Under'?'under':null:(index===0)!==flip?'home':'away';if(!side||index>1)continue;
      const kind=market.key==='totals'?'total':'spread',key=`${kind}:${side}:${o.point}`;outcomes[key]=decimal(o.price);marketInfo[key]={kind,side,point:o.point};
     }
    }
   }
   if(!outcomes.home||!outcomes.away||sport==='football'&&!outcomes.draw)continue;
   const updated=Math.min(...timestamps);if(!Number.isFinite(updated))continue;
   events.push({id:old?.id||namespace(league,row.id),sport,league:competitionName(league),home:old?.home||row.home_team,away:old?.away||row.away_team,start:Date.parse(row.commence_time),updated,outcomes,marketInfo,provider:'propline',providerSport:league,providerEventId:String(row.id),providerHomeId:old?.providerHomeId||(flip?row.away_team_id:row.home_team_id),providerAwayId:old?.providerAwayId||(flip?row.home_team_id:row.away_team_id),providerHomeKey:old?.providerHomeKey||(flip?row.away_team_key:row.home_team_key),providerAwayKey:old?.providerAwayKey||(flip?row.home_team_key:row.away_team_key)});
  }
 }
 known=[...events,...known.filter(e=>!events.some(updated=>updated.id===e.id))];
 for(const row of scores){
  if(!['final','cancelled'].includes(row.status))continue;
  for(const old of targets(row)){
   const event=old?.id||namespace(league,row.id);
   if(row.status==='cancelled'){results.push({event,winner:'void'});continue;}
   const flip=orientation(row,old);if(flip===null)continue;
   const regulation=CUP_SOURCES[league]?regulationScores[String(row.id)]:null;
   if(CUP_SOURCES[league]&&!regulation)continue;
   const homeScore=regulation?.home??row.home_score,awayScore=regulation?.away??row.away_score;
   if(!Number.isSafeInteger(homeScore)||!Number.isSafeInteger(awayScore)||homeScore<0||awayScore<0)continue;
   const home=flip?awayScore:homeScore,away=flip?homeScore:awayScore;if(sport==='basketball'&&home===away)continue;
   results.push({event,winner:home>away?'home':home<away?'away':'draw',home,away});
  }
 }
 return {events,results,coverage:[sport]};
}
export async function fetchPropLine(config,usage){
 const leagues=[...new Set((config.proplineLeagues||['soccer_portugal_primeira_liga','soccer_uefa_champions_league','basketball_nba']).map(canonicalCompetition))],budget=config.proplineBudget??900;
 check(config.proplineKey&&leagues.length>0&&leagues.length<=12&&leagues.every(l=>LEAGUES.includes(l)),'Configuração ou competição PropLine não suportada.');
 check(Number.isSafeInteger(budget)&&budget>=2&&budget<=1000,'Orçamento PropLine inválido (2–1000).');
 const day=new Date().toISOString().slice(0,10);if(usage.propline?.day!==day)usage.propline={day,used:0,oddsUsed:0,cursor:0};const u=usage.propline;
 const batch={events:[],results:[],coverage:[],invalidated:[],oddsPaused:false};
 const save=async()=>config.reserve?.(usage);
 async function request(path,odds=false){
  u.used++;if(odds)u.oddsUsed++;await save();
  const r=await fetch('https://api.prop-line.com/v1/sports/'+path,{headers:{'X-API-Key':config.proplineKey},signal:AbortSignal.timeout(10000)});
  for(const [header,key] of [['X-Daily-Used','used'],['X-Daily-Limit','limit']]){const value=r.headers.get(header);if(value!==null&&/^\d+$/.test(value))u[key]=key==='used'?Math.max(u.used,Number(value)):Number(value);}
  if(r.status===429||r.status===503){const delay=Number(r.headers.get('Retry-After'));u.retryAt=Date.now()+(Number.isFinite(delay)&&delay>0?delay:900)*1000;}
  if(r.headers.get('X-Daily-Remaining')==='0')u.retryAt=Date.parse(day+'T00:00:00Z')+86400000;
  await save();check(r.ok,'PropLine indisponível: verifica chave, cobertura e quota.');
  const text=await r.text();check(Buffer.byteLength(text)<=3000000,'Resposta PropLine demasiado grande.');return JSON.parse(text);
 }
 const start=u.cursor||0;
 for(let i=0;i<leagues.length;i++){
  if(u.retryAt>Date.now()||u.used>=Math.min(budget,u.limit??budget)||config.deadline&&Date.now()+20000>config.deadline){batch.oddsPaused=true;break;}
  const league=leagues[(start+i)%leagues.length];u.cursor=(start+i+1)%leagues.length;
  const scores=await request(league+'/scores?days_from=3');
  let rows=[],fetchedOdds=false;if(u.used<Math.min(budget,u.limit??budget)&&u.oddsUsed<Math.floor(budget*.6)&&!(u.retryAt>Date.now())){rows=await request(league+'/odds?markets=h2h,spreads,totals&bookmakers='+encodeURIComponent(config.proplineBook||'betclic_pt'),true);fetchedOdds=true;}else batch.oddsPaused=true;
  const regulationScores={};
  if(CUP_SOURCES[league])for(const score of scores.filter(row=>row.status==='final'&&(config.pendingEvents||[]).some(e=>e.providerSport===league&&[String(row.id),...(row.merged_from_event_ids||[]).map(String),...rows.filter(quote=>String(quote.id)===String(row.id)).flatMap(quote=>(quote.merged_from_event_ids||[]).map(String))].includes(e.providerEventId)))){
   if(config.deadline&&Date.now()+10000>config.deadline)break;
   const verified=await readRegulationScore(score,league,usage,config);if(verified)regulationScores[String(score.id)]=verified;else batch.error='Resultado aos 90 minutos por confirmar; liquidação pendente.';
  }
  const b=normalizePropLine(rows,scores,league,config.knownEvents||[],config.proplineBook,regulationScores);batch.events.push(...b.events);batch.results.push(...b.results);batch.coverage.push(...b.coverage);
  if(fetchedOdds)batch.invalidated.push(...(config.knownEvents||[]).filter(e=>e.providerSport===league&&!b.events.some(row=>row.id===e.id)).map(e=>e.id));
 }
 batch.coverage=[...new Set(batch.coverage)];return batch;
}
