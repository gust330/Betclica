import {COMPETITION_NAMES,CUP_SOURCES,canonicalCompetition,competitionName} from '../public/competitions.js';
import {readRegulationScore} from './regulation.js';
const LEAGUES=Object.keys(COMPETITION_NAMES);
const check=(ok,message)=>{if(!ok)throw new Error(message);};
function decimal(price){check(typeof price==='number'&&Number.isFinite(price)&&Math.abs(price)>=100,'Preço PropLine inválido.');const value=price>0?1+price/100:1+100/-price;check(value>1&&value<=1000,'Preço PropLine inválido.');return value;}
const namespace=(sport,id)=>`propline:${sport}:${id}`;
export function normalizePropLine(rows,scores,league,known=[],book='betclic_pt',regulationScores={}){
 check(LEAGUES.includes(league)&&Array.isArray(rows)&&Array.isArray(scores)&&rows.length<=2000&&scores.length<=2000,'Resposta PropLine inválida.');
 const sport=league.startsWith('soccer_')?'football':'basketball',events=[],results=[];
 function targets(row){check((typeof row.id==='string'||Number.isSafeInteger(row.id))&&Array.isArray(row.merged_from_event_ids||[]),'Identificador PropLine inválido.');const ids=[String(row.id),...(row.merged_from_event_ids||[]).map(String)];check(ids.every(id=>/^[A-Za-z0-9_.-]{1,100}$/.test(id)),'Identificador PropLine inválido.');const found=known.filter(e=>e.providerSport===league&&ids.includes(e.providerEventId));return found.length?found:[null];}
 function orientation(row,old){
  if(!old)return false;let flipped=null;
  for(const [homeKey,awayKey,rowHome,rowAway] of [['providerHomeId','providerAwayId','home_team_id','away_team_id'],['providerHomeKey','providerAwayKey','home_team_key','away_team_key']]){
   const before=[old[homeKey],old[awayKey]],after=[row[rowHome],row[rowAway]];
   const direct=before.every((value,i)=>!value||!after[i]||value===after[i]),reverse=before.every((value,i)=>!value||!after[1-i]||value===after[1-i]);
   if(!direct&&!reverse)return null;
   if(direct!==reverse){if(flipped!==null&&flipped!==reverse)return null;flipped=reverse;}
  }
  if(flipped!==null)return flipped;
  if(old.home===row.home_team&&old.away===row.away_team)return false;
  if(old.home===row.away_team&&old.away===row.home_team)return true;return null;
 }

 for(const row of rows){
  if(row.live||row.status&&row.status!=='upcoming')continue;
  check([row.home_team,row.away_team].every(name=>typeof name==='string'&&name.length>0&&name.length<=100)&&Number.isSafeInteger(Date.parse(row.commence_time)),'Identidade ou data PropLine inválida.');
  const markets=row.bookmakers?.find(b=>b.key===book)?.markets?.filter(m=>m.period==null&&m.team==null&&m.suspended_at==null&&(!m.line_type||m.line_type==='main')&&['h2h','spreads','totals'].includes(m.key))||[];
  if(!markets.some(m=>m.key==='h2h'))continue;
  for(const old of targets(row)){
   const flip=orientation(row,old);if(flip===null)continue;const outcomes={},marketInfo={},timestamps=[];
   for(const market of markets){
    timestamps.push(Date.parse(market.last_update));
    for(const [index,o] of (market.outcomes||[]).entries()){
     const rawSide=['home','away','draw'].includes(o.side)?o.side:market.outcomes.length>=2?(index===0?'home':index===1?'away':'draw'):null;
     const teamSide=flip&&['home','away'].includes(rawSide)?rawSide==='home'?'away':'home':rawSide;
     if(market.key==='h2h'){if(index>2||!teamSide)continue;const side=teamSide;if(side==='draw'&&sport!=='football')continue;outcomes[side]=decimal(o.price);}
     else if(Number.isFinite(o.point)&&Number.isInteger(o.point*2)&&Math.abs(o.point)<=10000){
      const side=market.key==='totals'?o.name==='Over'?'over':o.name==='Under'?'under':null:teamSide;if(!side||side==='draw'||index>1)continue;
      const kind=market.key==='totals'?'total':'spread',key=`${kind}:${side}:${o.point}`;outcomes[key]=decimal(o.price);marketInfo[key]={kind,side,point:o.point};
     }
    }
   }
   if(!outcomes.home||!outcomes.away||sport==='football'&&!outcomes.draw)continue;
   const updated=Math.min(...timestamps);if(!Number.isSafeInteger(updated)||updated>Date.now()+60000)continue;
   check(Object.keys(outcomes).length<=100,'Demasiados mercados PropLine.');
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
   if(!Number.isSafeInteger(homeScore)||!Number.isSafeInteger(awayScore)||homeScore<0||awayScore<0||homeScore>10000||awayScore>10000)continue;
   const home=flip?awayScore:homeScore,away=flip?homeScore:awayScore;if(sport==='basketball'&&home===away)continue;
   results.push({event,winner:home>away?'home':home<away?'away':'draw',home,away});
  }
 }
 return {events,results,coverage:[sport]};
}
export async function fetchPropLine(config,usage){
 const leagues=[...new Set((config.proplineLeagues||['soccer_portugal_primeira_liga','soccer_uefa_champions_league','basketball_nba']).map(canonicalCompetition))],budget=config.proplineBudget??900;
 const pending=(config.pendingEvents||[]).filter(e=>e.id?.startsWith('propline:'));
 check(config.proplineKey&&leagues.length>0&&leagues.length<=12&&[...leagues,...pending.map(e=>e.providerSport)].every(l=>LEAGUES.includes(l)),'Configuração ou competição PropLine não suportada.');
 check(Number.isSafeInteger(budget)&&budget>=2&&budget<=1000,'Orçamento PropLine inválido (2–1000).');
 const day=new Date().toISOString().slice(0,10);if(usage.propline?.day!==day)usage.propline={day,used:0,oddsUsed:0,cursor:0};const u=usage.propline;
 u.scoreAt??={};u.verified??=[];
 const batch={events:[],results:[],coverage:[],invalidated:[],oddsPaused:false};
 const save=async()=>config.reserve?.(usage);
 const available=()=>!(u.retryAt>Date.now())&&u.used<Math.min(budget,u.limit??budget)&&!(config.deadline&&Date.now()+20000>config.deadline);
 let successful=0;
 async function request(path,odds=false){
  u.used++;if(odds)u.oddsUsed++;await save();
  const r=await fetch('https://api.prop-line.com/v1/sports/'+path,{headers:{'X-API-Key':config.proplineKey},signal:AbortSignal.timeout(10000)});
  for(const [header,key] of [['X-Daily-Used','used'],['X-Daily-Limit','limit']]){const value=r.headers.get(header);if(value!==null&&/^\d+$/.test(value))u[key]=key==='used'?Math.max(u.used,Number(value)):Number(value);}
  if(r.status===429||r.status===503){const delay=Number(r.headers.get('Retry-After'));u.retryAt=Date.now()+(Number.isFinite(delay)&&delay>0?delay:900)*1000;}
  if(r.headers.get('X-Daily-Remaining')==='0')u.retryAt=Date.parse(day+'T00:00:00Z')+86400000;
  await save();check(r.ok,'PropLine indisponível: verifica chave, cobertura e quota.');
  const text=await r.text();check(Buffer.byteLength(text)<=3000000,'Resposta PropLine demasiado grande.');return JSON.parse(text);
 }
 function failed(){batch.error='PropLine parcialmente indisponível; resultados recebidos preservados.';batch.oddsPaused=true;}
 const known=[...(config.knownEvents||[]),...pending.filter(e=>!(config.knownEvents||[]).some(old=>old.id===e.id))],scoresByLeague=new Map();
 async function readScores(league){
  if(!available())return;
  u.scoreAt[league]=Date.now();await save();
  try{
   const scores=await request(league+'/scores?days_from=3');
   normalizePropLine([],scores,league,known,config.proplineBook);
   scoresByLeague.set(league,scores);if(!u.verified.includes(league))u.verified.push(league);successful++;await appendResults(league,scores);
  }catch{failed();}
 }
 const due=pending.filter(e=>!Number.isFinite(e.start)||e.start<=Date.now());
 const recent=known.filter(e=>e.id?.startsWith('propline:')&&e.result&&e.settlementDeadline&&e.start>=Date.now()-3*86400000),checked=[...due,...recent];
 // Accepted tickets consume result capacity before discovery or new quotes.
 for(const league of new Set(due.map(e=>e.providerSport)))if(Date.now()-(u.scoreAt[league]||0)>=900000)await readScores(league);
 for(const league of new Set(recent.map(e=>e.providerSport)))if(Date.now()-(u.scoreAt[league]||0)>=3600000)await readScores(league);
 const start=(u.cursor||0)%leagues.length,ordered=leagues.map((_,i)=>leagues[(start+i)%leagues.length]);
 for(const league of ordered){
  if(!available())break;
  if(!u.verified.includes(league)&&!scoresByLeague.has(league)&&u.oddsUsed<Math.floor(budget*.6))await readScores(league);
 }
 // A merged final may no longer appear in odds; the free ID crosswalk includes recent aliases.
 async function appendResults(league,scores){
  const unresolved=checked.filter(e=>e.providerSport===league&&!scores.some(r=>String(r.id)===e.providerEventId||(r.merged_from_event_ids||[]).includes(e.providerEventId)));
  if(unresolved.length&&available())try{
   const ids=await request(league+'/ids');check(Array.isArray(ids)&&ids.length<=2000,'Identidades PropLine inválidas.');
   for(const score of scores){const identity=ids.find(r=>String(r.id)===String(score.id));if(identity&&Array.isArray(identity.merged_from_event_ids)){const merged=[...new Set([...(score.merged_from_event_ids||[]),...identity.merged_from_event_ids])];normalizePropLine([],[{...score,merged_from_event_ids:merged}],league,known,config.proplineBook);score.merged_from_event_ids=merged;}}
  }catch{failed();}
  const regulationScores={};
  if(CUP_SOURCES[league])for(const score of scores.filter(row=>row.status==='final'&&checked.some(e=>e.providerSport===league&&[String(row.id),...(row.merged_from_event_ids||[]).map(String)].includes(e.providerEventId)))){
   if(config.deadline&&Date.now()+10000>config.deadline)break;
   const verified=await readRegulationScore(score,league,usage,config);if(verified)regulationScores[String(score.id)]=verified;else batch.error='Resultado aos 90 minutos por confirmar; liquidação pendente.';
  }
  const b=normalizePropLine([],scores,league,known,config.proplineBook,regulationScores);batch.results.push(...b.results);batch.coverage.push(...b.coverage);
 }
 for(const [index,league] of ordered.entries()){
  if(!available()||u.oddsUsed>=Math.floor(budget*.6)){batch.oddsPaused=true;break;}
  u.cursor=(start+index+1)%leagues.length;
  if(!u.verified.includes(league)){batch.oddsPaused=true;continue;}
  try{
   const rows=await request(league+'/odds?markets=h2h,spreads,totals&bookmakers='+encodeURIComponent(config.proplineBook||'betclic_pt'),true);
   const b=normalizePropLine(rows,[],league,known,config.proplineBook);batch.events.push(...b.events);batch.coverage.push(...b.coverage);successful++;
   batch.invalidated.push(...known.filter(e=>e.providerSport===league&&!b.events.some(row=>row.id===e.id)).map(e=>e.id));
  }catch{failed();}
 }
 if(batch.error&&!successful)throw new Error(batch.error);
 batch.coverage=[...new Set(batch.coverage)];return batch;
}
