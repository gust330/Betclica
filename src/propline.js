import {COMPETITION_NAMES,CUP_SOURCES,SEASONAL_COMPETITIONS,DEFAULT_COMPETITIONS,canonicalCompetition,competitionName} from '../public/competitions.js';
import {readRegulationScore,readFootballDetails,readFootballEventIds} from './regulation.js';
import {quoteUpdatedAt} from '../public/markets.js';
const LEAGUES=Object.keys(COMPETITION_NAMES);
const check=(ok,message)=>{if(!ok)throw new Error(message);};
function decimal(price){check(typeof price==='number'&&Number.isFinite(price)&&Math.abs(price)>=100,'Preço PropLine inválido.');const value=price>0?1+price/100:1+100/-price;check(value>1&&value<=1000,'Preço PropLine inválido.');return value;}
const namespace=(sport,id)=>`propline:${sport}:${id}`;
const STAT_MARKETS={total_corners:'corners',team_corners:'corners',total_shots:'shots',team_shots:'shots',total_shots_on_target:'shots_on_target',team_shots_on_target:'shots_on_target'};
const FOOTBALL_MARKETS=['both_teams_to_score','double_chance','draw_no_bet','correct_score','anytime_goal_scorer','2plus_goals',...Object.keys(STAT_MARKETS)];
const resultIdentity=row=>/^\d+$/.test(String(row.espn_event_id||''))&&[row.home_team_id,row.away_team_id].every(id=>/^espn\.soccer:\d+$/.test(id||''))&&row.home_team_id!==row.away_team_id;
const SCORER_MARKETS=['anytime_goal_scorer','2plus_goals'];
const playerName=o=>o.description||(!['Yes','No','Over','Under'].includes(o.name)?o.name:null);
const normalizedName=name=>typeof name==='string'?name.normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toLowerCase():'';
export function propLineDiscoveryLimit(usage,budget,now=Date.now()){
 const cap=Math.floor(Math.min(budget,usage.limit??budget)*.6),remaining=Math.max(0,cap-usage.oddsUsed);
 const date=new Date(now),reset=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()+1);
 // The application admits one background refresh per 12 minutes. Spread discovery
 // across the remaining UTC-day slots instead of emptying it on the first leagues.
 const slots=Math.max(1,Math.ceil((reset-now)/720000));
 return Math.min(cap,usage.oddsUsed+Math.ceil(remaining/slots));
}
export function seasonalAvailability(rows,leagues){
 check(Array.isArray(rows)&&rows.length<=500&&rows.every(row=>row&&typeof row.key==='string'&&/^[a-z0-9_]{1,100}$/.test(row.key)&&typeof row.active==='boolean'),'Catálogo PropLine inválido.');
 return Object.fromEntries(leagues.map(league=>{
  const title=league==='soccer_fifa_world_cup'?/^FIFA World Cup(?: \d{4})?$/i:/^UEFA (?:Euro|European Championship)(?: \d{4})?$/i;
  const matches=rows.filter(row=>(canonicalCompetition(row.key)===league||title.test(row.title||''))&&!/qualif|women|outright|winner|club/.test(row.key)&&row.has_outrights!==true);
  return [league,matches.length===1?{status:matches[0].active?'active':'inactive',key:matches[0].key}:{status:'unconfirmed'}];
 }));
}
export function confirmedPlayerId(data,league,name){
 const search=normalizedName(name);if(!search||data?.sport_key!==league||normalizedName(data.search)!==search||!Array.isArray(data.players)||data.players.length>=100)return null;
 const matches=data.players.filter(p=>p&&[p.name,...Array.isArray(p.known_names)?p.known_names:[]].some(alias=>normalizedName(alias)===search));
 if(!matches.length||matches.some(p=>!/^espn:\d{1,12}$/.test(p.player_id||'')))return null;
 const ids=new Set(matches.map(p=>p.player_id));return ids.size===1?[...ids][0]:null;
}
function footballSelection(m,o,row,flip){
 const swap=side=>flip?side==='home'?'away':side==='away'?'home':side==='home_draw'?'away_draw':side==='away_draw'?'home_draw':side:side;
 const name=String(o.name||''),side=o.side==='home'||o.side==='away'?o.side:name===row.home_team?'home':name===row.away_team?'away':null;
 if(Object.hasOwn(STAT_MARKETS,m.key)&&resultIdentity(row)){
  const team=m.key.startsWith('team_'),scope=team?(m.team===row.home_team?'home':m.team===row.away_team?'away':null):!m.team?'total':null,direction=name==='Over'?'over':name==='Under'?'under':null;
  if(scope&&direction&&Number.isFinite(o.point)&&o.point>=0&&o.point<=10000&&Number.isInteger(o.point*2))return {kind:'stat_total',stat:STAT_MARKETS[m.key],side:swap(scope),direction,point:o.point};
 }
 if(m.key==='totals'&&m.team){const team=m.team===row.home_team?'home':m.team===row.away_team?'away':null,direction=name==='Over'?'over':name==='Under'?'under':null;if(team&&direction&&Number.isFinite(o.point)&&o.point>=0&&Number.isInteger(o.point*2))return {kind:'team_total',side:swap(team),direction,point:o.point};}
 if(m.key==='both_teams_to_score'&&['Yes','No'].includes(name))return {kind:'btts',side:name==='Yes'?'yes':'no'};
 if(m.key==='draw_no_bet'&&side)return {kind:'draw_no_bet',side:swap(side)};
 if(m.key==='double_chance'){
  const names={home_draw:['1X','Home or Draw',`${row.home_team} or Draw`,`${row.home_team}/Draw`],away_draw:['X2','Draw or Away',`Draw or ${row.away_team}`,`Draw/${row.away_team}`],home_away:['12','Home or Away',`${row.home_team} or ${row.away_team}`,`${row.home_team}/${row.away_team}`]};
  const choice=Object.entries(names).find(([,values])=>values.includes(name))?.[0];if(choice)return {kind:'double_chance',side:swap(choice)};
 }
 if(m.key==='correct_score'){const score=name.match(/^(\d{1,2})\s*[-:]\s*(\d{1,2})$/);if(score&&Number(score[1])<=30&&Number(score[2])<=30)return {kind:'correct_score',home:Number(score[flip?2:1]),away:Number(score[flip?1:2])};}
 if(['anytime_goal_scorer','2plus_goals'].includes(m.key)&&/^espn:\d{1,12}$/.test(o.player_id||'')&&resultIdentity(row)){
  const label=playerName(o);
  if(typeof label==='string'&&label.length>0&&label.length<=100&&!['No','Under'].includes(name))return {kind:'player',stat:'goals',playerId:o.player_id,playerName:label,point:m.key==='anytime_goal_scorer'?.5:1.5,direction:'over'};
 }
 return null;
}
const marketKey=m=>m.kind==='player'?`player:${m.playerId}:${m.stat}:${m.direction}:${m.point}`:m.kind==='stat_total'?`stat_total:${m.stat}:${m.side}:${m.direction}:${m.point}`:m.kind==='correct_score'?`correct_score:${m.home}:${m.away}`:m.kind==='team_total'?`team_total:${m.side}:${m.direction}:${m.point}`:`${m.kind}:${m.side}`;
function marketCoverage(rows,events,league,book,extended){
 const report={league,at:Date.now(),fixtures:0,offeredPlayers:0,missingPlayerIds:0,missingMatchIds:0,stalePlayers:0,available:{result:0,goals:0,players:0,stats:0}};
 for(const row of rows){
  if(row.is_outright===true||row.live||row.status&&row.status!=='upcoming')continue;
  const source=row.bookmakers?.find(b=>b.key===book);if(!source)continue;report.fixtures++;
  for(const market of source.markets||[]){
   if(market.period!=null||market.suspended_at!=null||!['anytime_goal_scorer','2plus_goals'].includes(market.key))continue;
   for(const outcome of market.outcomes||[]){report.offeredPlayers++;if(!/^espn:\d{1,12}$/.test(outcome.player_id||''))report.missingPlayerIds++;if(!resultIdentity(row))report.missingMatchIds++;}
  }
 }
 const seen=new Set();
 for(const event of events)for(const key of Object.keys(event.outcomes)){
  const id=event.providerEventId+':'+key;if(seen.has(id))continue;seen.add(id);
  const m=event.marketInfo?.[key],category=m?.kind==='player'?'players':m?.kind==='stat_total'?'stats':['total','team_total','btts'].includes(m?.kind)?'goals':'result';
  if(!extended&&m&&!['total','spread'].includes(m.kind))continue;
  if(event.start>Date.now()&&Date.now()-quoteUpdatedAt(event,key)<900000)report.available[category]++;else if(category==='players')report.stalePlayers++;
 }
 return report;
}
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
  if(row.is_outright===true||row.live||row.status&&row.status!=='upcoming')continue;
  check([row.home_team,row.away_team].every(name=>typeof name==='string'&&name.length>0&&name.length<=100)&&Number.isSafeInteger(Date.parse(row.commence_time)),'Identidade ou data PropLine inválida.');
  const markets=row.bookmakers?.find(b=>b.key===book)?.markets?.filter(m=>m.period==null&&m.suspended_at==null&&['h2h','spreads','totals',...sport==='football'?FOOTBALL_MARKETS:[]].includes(m.key)&&(!m.team||sport==='football'&&(m.key==='totals'||m.key.startsWith('team_'))))||[];
  if(!markets.some(m=>m.key==='h2h'))continue;
  for(const old of targets(row)){
   const flip=orientation(row,old);if(flip===null||old?.providerEspnEventId&&row.espn_event_id!=null&&String(row.espn_event_id)!==old.providerEspnEventId)continue;const outcomes={},marketInfo={},quoteUpdated={},timestamps=[];
   for(const market of markets){
    const timestamp=Date.parse(market.last_update);if(!Number.isSafeInteger(timestamp)||timestamp>Date.now()+60000)continue;timestamps.push(timestamp);
    for(const [index,o] of (market.outcomes||[]).entries()){
     if(o.last_seen_at&&(!Number.isFinite(Date.parse(o.last_seen_at))||Date.parse(o.last_seen_at)<Date.parse(market.last_update)))continue;
     if(sport==='football'&&(market.team||FOOTBALL_MARKETS.includes(market.key))){const info=footballSelection(market,o,row,flip);if(info&&Object.keys(outcomes).length<100){const key=marketKey(info);outcomes[key]=decimal(o.price);marketInfo[key]=info;quoteUpdated[key]=timestamp;}continue;}
     const rawSide=['home','away','draw'].includes(o.side)?o.side:market.outcomes.length>=2?(index===0?'home':index===1?'away':'draw'):null;
     const teamSide=flip&&['home','away'].includes(rawSide)?rawSide==='home'?'away':'home':rawSide;
     if(market.key==='h2h'){if(index>2||!teamSide)continue;const side=teamSide;if(side==='draw'&&sport!=='football')continue;outcomes[side]=decimal(o.price);quoteUpdated[side]=timestamp;}
     else if(Number.isFinite(o.point)&&Number.isInteger(o.point*2)&&Math.abs(o.point)<=10000){
      const side=market.key==='totals'?o.name==='Over'?'over':o.name==='Under'?'under':null:teamSide;if(!side||side==='draw'||index>1)continue;
      const kind=market.key==='totals'?'total':'spread',key=`${kind}:${side}:${o.point}`;outcomes[key]=decimal(o.price);marketInfo[key]={kind,side,point:o.point};quoteUpdated[key]=timestamp;
     }
    }
   }
   if(!outcomes.home||!outcomes.away||sport==='football'&&!outcomes.draw)continue;
   const updated=Math.min(...timestamps);if(!Number.isSafeInteger(updated)||updated>Date.now()+60000)continue;
   check(Object.keys(outcomes).length<=100,'Demasiados mercados PropLine.');
   events.push({id:old?.id||namespace(league,row.id),sport,league:competitionName(league),home:old?.home||row.home_team,away:old?.away||row.away_team,start:Date.parse(row.commence_time),updated,outcomes,marketInfo,quoteUpdated,
    provider:'propline',providerBook:book,providerSport:league,providerEventId:String(row.id),providerEspnEventId:old?.providerEspnEventId||(/^\d+$/.test(String(row.espn_event_id))?String(row.espn_event_id):undefined),
    providerHomeId:old?.providerHomeId||(flip?row.away_team_id:row.home_team_id),providerAwayId:old?.providerAwayId||(flip?row.home_team_id:row.away_team_id),providerHomeKey:old?.providerHomeKey||(flip?row.away_team_key:row.home_team_key),providerAwayKey:old?.providerAwayKey||(flip?row.home_team_key:row.away_team_key)});
  }
 }
 known=[...events,...known.filter(e=>!events.some(updated=>updated.id===e.id))];
 for(const row of scores){
  if(row.is_outright===true)continue;
  if(!['final','cancelled'].includes(row.status))continue;
  for(const old of targets(row)){
   const event=old?.id||namespace(league,row.id);
   if(row.status==='cancelled'){results.push({event,winner:'void'});continue;}
   const flip=orientation(row,old);if(flip===null||old?.providerEspnEventId&&row.espn_event_id&&String(row.espn_event_id)!==old.providerEspnEventId)continue;
   const regulation=regulationScores[String(row.id)];
   if(CUP_SOURCES[league]&&!regulation)continue;
   const homeScore=regulation?.home??row.home_score,awayScore=regulation?.away??row.away_score;
   if(!Number.isSafeInteger(homeScore)||!Number.isSafeInteger(awayScore)||homeScore<0||awayScore<0||homeScore>10000||awayScore>10000)continue;
   const home=flip?awayScore:homeScore,away=flip?homeScore:awayScore;if(sport==='basketball'&&home===away)continue;
   const stats=regulation?.stats&&Object.fromEntries(Object.entries(regulation.stats).map(([key,pair])=>[key,flip?{home:pair.away,away:pair.home}:pair]));
   results.push({event,winner:home>away?'home':home<away?'away':'draw',home,away,...regulation?.players?{players:regulation.players}:{},...stats?{stats}:{}});
  }
 }
 return {events,results,coverage:[sport]};
}
export async function fetchPropLine(config,usage){
 const leagues=[...new Set((config.proplineLeagues||DEFAULT_COMPETITIONS).map(canonicalCompetition))],budget=config.proplineBudget??900;
 const pending=(config.pendingEvents||[]).filter(e=>e.id?.startsWith('propline:'));
 check(config.proplineKey&&leagues.length>0&&leagues.length<=12&&[...leagues,...pending.map(e=>e.providerSport)].every(l=>LEAGUES.includes(l)),'Configuração ou competição PropLine não suportada.');
 check(Number.isSafeInteger(budget)&&budget>=2&&budget<=1000,'Orçamento PropLine inválido (2–1000).');
 const focus=config.proplineFocus;check(!focus||leagues.includes(focus),'Competição de atualização inválida.');
 const day=new Date().toISOString().slice(0,10);if(usage.propline?.day!==day)usage.propline={day,used:0,oddsUsed:0,cursor:0,quoteAt:usage.propline?.quoteAt||{},...usage.propline?.seasonal?{seasonal:usage.propline.seasonal}:{}};const u=usage.propline;
 u.oddsUsed??=0;u.scoreAt??={};u.quoteAt??={};u.verified??=[];u.idMaps??={};u.playerIds??={};let playerReads=0;
 const window=Math.floor(Date.now()/720000);
 if(u.discoveryWindow?.window!==window){const limit=propLineDiscoveryLimit(u,budget),reserve=Math.min(2,Math.max(0,Math.floor((limit-u.oddsUsed)/2)));u.discoveryWindow={window,limit,backgroundLimit:limit-reserve};}
 const discoveryLimit=focus?u.discoveryWindow.limit:u.discoveryWindow.backgroundLimit??u.discoveryWindow.limit;
 const batch={events:[],results:[],coverage:[],invalidated:[],oddsPaused:u.retryAt>Date.now()||u.used>=Math.min(budget,u.limit??budget),marketCoverage:{book:config.proplineBook||'betclic_pt',budget,extended:!!config.extendedMarkets,at:Date.now(),leagues:[]}};
 if(focus)batch.quoteRefresh={status:u.retryAt>Date.now()?'unavailable':'budget',retryAt:Math.max(u.retryAt||0,u.used>=Math.min(budget,u.limit??budget)||u.oddsUsed>=Math.floor(Math.min(budget,u.limit??budget)*.6)?Date.parse(day+'T00:00:00Z')+86400000:(window+1)*720000)};
 const save=async()=>config.reserve?.(usage);
 const available=()=>!(u.retryAt>Date.now())&&u.used<Math.min(budget,u.limit??budget)&&!(config.deadline&&Date.now()+20000>config.deadline);
 const canDiscover=()=>available()&&u.oddsUsed<Math.min(discoveryLimit,Math.floor(Math.min(budget,u.limit??budget)*.6));
 let successful=0;
 async function request(path,odds=false){
  u.used++;if(odds)u.oddsUsed++;await save();
  const [league,...rest]=path.split('/'),sportKey=u.seasonal?.entries?.[league]?.key;
  if(sportKey)path=[sportKey,...rest].join('/');
  const r=await fetch('https://api.prop-line.com/v1/sports'+(path?'/'+path:''),{headers:{'X-API-Key':config.proplineKey},signal:AbortSignal.timeout(10000)});
  for(const [header,key] of [['X-Daily-Used','used'],['X-Daily-Limit','limit']]){const value=r.headers.get(header);if(value!==null&&/^\d+$/.test(value))u[key]=key==='used'?Math.max(u.used,Number(value)):Number(value);}
  if(r.status===429||r.status===503){const delay=Number(r.headers.get('Retry-After'));u.retryAt=Date.now()+(Number.isFinite(delay)&&delay>0?delay:900)*1000;}
  if(r.headers.get('X-Daily-Remaining')==='0')u.retryAt=Date.parse(day+'T00:00:00Z')+86400000;
  await save();check(r.ok,'PropLine indisponível: verifica chave, cobertura e quota.');
  const text=await r.text();check(Buffer.byteLength(text)<=3000000,'Resposta PropLine demasiado grande.');return JSON.parse(text);
 }
 function failed(){batch.error='PropLine parcialmente indisponível; resultados recebidos preservados.';batch.oddsPaused=true;}
 const known=[...(config.knownEvents||[]),...pending.filter(e=>!(config.knownEvents||[]).some(old=>old.id===e.id))],scoresByLeague=new Map();
 async function readIds(league,discovery=false){
  const cached=u.idMaps[league];if(cached&&Date.now()-cached.at<(discovery?3600000:60000))return cached.rows;
  if(discovery?!canDiscover():!available())return cached?.rows||[];
  const entry={at:Date.now(),rows:cached?.rows||[]};u.idMaps[league]=entry;await save();
  try{
   const ids=await request(league+'/ids',discovery);check(Array.isArray(ids)&&ids.length<=2000,'Identidades PropLine inválidas.');
   entry.rows=ids.map(row=>{
    const id=String(row.id),merged=(row.merged_from_event_ids||[]);check(/^[A-Za-z0-9_.-]{1,100}$/.test(id)&&Array.isArray(merged)&&merged.every(value=>/^[A-Za-z0-9_.-]{1,100}$/.test(String(value))),'Identidades PropLine inválidas.');
    return {id,merged_from_event_ids:merged.map(String),espn_event_id:/^\d+$/.test(String(row.espn_event_id))?String(row.espn_event_id):null,home_team_id:typeof row.home_team_id==='string'?row.home_team_id:null,away_team_id:typeof row.away_team_id==='string'?row.away_team_id:null};
   });await save();return entry.rows;
  }catch{batch.error='Identidades dos mercados por confirmar; cotações principais preservadas.';return entry.rows;}
 }
 async function withEspnIds(rows,league){
  check(Array.isArray(rows)&&rows.length<=2000,'Resposta PropLine inválida.');
  const accepted=known.filter(e=>e.providerSport===league&&e.providerEspnEventId).map(e=>({id:e.providerEventId,espn_event_id:e.providerEspnEventId,home_team_id:e.providerHomeId,away_team_id:e.providerAwayId}));
  const find=(row,ids)=>{
   const matches=ids.filter(id=>[String(id.id),...(id.merged_from_event_ids||[])].includes(String(row.id))&&id.home_team_id===row.home_team_id&&id.away_team_id===row.away_team_id&&resultIdentity(id));
   return [...new Set(matches.map(id=>String(id.espn_event_id)))];
  };
  const needs=row=>row.is_outright!==true&&!row.espn_event_id&&row.bookmakers?.find(b=>b.key===(config.proplineBook||'betclic_pt'))?.markets?.some(m=>Object.hasOwn(STAT_MARKETS,m.key)||['anytime_goal_scorer','2plus_goals'].includes(m.key));
  let ids=[...accepted,...(u.idMaps[league]?.rows||[])];
  if(rows.some(row=>needs(row)&&find(row,ids).length===0))ids=[...accepted,...await readIds(league,true)];
  rows=rows.map(row=>{if(!needs(row))return row;const values=find(row,ids);return values.length===1?{...row,espn_event_id:values[0]}:row;});
  const unresolved=rows.filter(row=>needs(row)&&find(row,ids).length===0);
  const schedule=await readFootballEventIds(unresolved,league,usage,config);
  return rows.map(row=>schedule.has(String(row.id))?{...row,espn_event_id:schedule.get(String(row.id))}:row);
 }
 async function withPlayerIds(rows,league){
  let reads=0;const book=config.proplineBook||'betclic_pt';
  for(const row of rows){
   if(row.is_outright===true||!resultIdentity(row)||row.live||row.status&&row.status!=='upcoming')continue;
   for(const market of row.bookmakers?.find(b=>b.key===book)?.markets||[]){
    const updated=Date.parse(market.last_update);
    if(!SCORER_MARKETS.includes(market.key)||market.period!=null||market.suspended_at!=null||!Number.isSafeInteger(updated)||updated>Date.now()+60000||Date.now()-updated>=900000)continue;
    for(const outcome of market.outcomes||[]){
     if(outcome.player_id!=null&&outcome.player_id!==''||['No','Under'].includes(outcome.name))continue;
     const name=playerName(outcome),search=normalizedName(name);if(typeof name!=='string'||name.length>100||search.length<2)continue;
     const key=league+':'+search,now=Date.now();let cached=u.playerIds[key];
     if(!cached||now-cached.at>=(cached.id?86400000:3600000)){
      if(reads>=2||playerReads>=4||!canDiscover())continue;
      reads++;playerReads++;cached={at:now,id:null};
      u.playerIds[key]=cached;
      // Bound persisted aliases; the entire cache also resets with the UTC daily budget.
      while(Object.keys(u.playerIds).length>128)delete u.playerIds[Object.keys(u.playerIds)[0]];
      try{cached.id=confirmedPlayerId(await request(league+'/players?search='+encodeURIComponent(name)+'&limit=100',true),league,name);}
      catch{batch.error='Identidades dos jogadores por confirmar; cotações principais preservadas.';}
      await save();
     }
     if(cached.id)outcome.player_id=cached.id;
    }
   }
  }
  return rows;
 }
 async function readScores(league,discovery=false){
  if(discovery?!canDiscover():!available())return;
  u.scoreAt[league]=Date.now();await save();
  try{
   const scores=await request(league+'/scores?days_from=3',discovery);
   normalizePropLine([],scores,league,known,config.proplineBook);
   scoresByLeague.set(league,scores);if(!u.verified.includes(league))u.verified.push(league);successful++;await appendResults(league,scores);
  }catch{failed();}
 }
 const due=pending.filter(e=>!Number.isFinite(e.start)||e.start<=Date.now());
 const recent=known.filter(e=>e.id?.startsWith('propline:')&&e.result&&e.settlementDeadline&&e.start>=Date.now()-3*86400000),checked=[...due,...recent];
 // Accepted tickets consume result capacity before discovery or new quotes.
 for(const league of new Set(due.map(e=>e.providerSport)))if(Date.now()-(u.scoreAt[league]||0)>=900000)await readScores(league);
 for(const league of new Set(recent.map(e=>e.providerSport)))if(Date.now()-(u.scoreAt[league]||0)>=3600000)await readScores(league);
 const start=(u.cursor||0)%leagues.length,ordered=focus?[focus]:leagues.map((_,i)=>leagues[(start+i)%leagues.length]);
 if(!focus){
  const overdue=new Map();
  for(const event of known){
   if(event.result||event.start<=Date.now())continue;
   const stamps=['home','draw','away'].filter(key=>Object.hasOwn(event.outcomes||{},key)).map(key=>quoteUpdatedAt(event,key));
   const oldest=Math.min(...stamps);if(oldest<=Date.now()-900000)overdue.set(event.providerSport,Math.min(overdue.get(event.providerSport)??Infinity,oldest));
  }
  ordered.sort((a,b)=>(overdue.get(a)??Infinity)-(overdue.get(b)??Infinity));
 }
 const seasonal=leagues.filter(league=>SEASONAL_COMPETITIONS.includes(league));
 if(seasonal.length&&(!focus||seasonal.includes(focus))){
  const cached=u.seasonal;
  if((!cached||Date.now()-cached.at>=(cached.failed?900000:21600000))&&canDiscover()){
   u.seasonal={at:Date.now(),entries:{},failed:true};await save();
   try{u.seasonal.entries=seasonalAvailability(await request('',true),seasonal);u.seasonal.failed=false;await save();}catch{batch.error='Competições de seleções por confirmar; restantes mercados preservados.';}
  }
  batch.marketCoverage.seasonal=seasonal.map(league=>({league,status:u.seasonal?.entries?.[league]?.status||'unconfirmed'}));
 }
 // A merged final may no longer appear in odds; the free ID crosswalk includes recent aliases.
 async function appendResults(league,scores){
  const unresolved=checked.filter(e=>e.providerSport===league&&!scores.some(r=>String(r.id)===e.providerEventId||(r.merged_from_event_ids||[]).includes(e.providerEventId)));
  if(unresolved.length&&available())try{
   const ids=await readIds(league);
   for(const score of scores){const identity=ids.find(r=>String(r.id)===String(score.id));if(identity&&Array.isArray(identity.merged_from_event_ids)){const merged=[...new Set([...(score.merged_from_event_ids||[]),...identity.merged_from_event_ids])];normalizePropLine([],[{...score,merged_from_event_ids:merged}],league,known,config.proplineBook);score.merged_from_event_ids=merged;}}
  }catch{failed();}
  const regulationScores={};
  for(const score of scores.filter(row=>row.status==='final'&&checked.some(e=>e.providerSport===league&&[String(row.id),...(row.merged_from_event_ids||[]).map(String)].includes(e.providerEventId)))){
   if(config.deadline&&Date.now()+10000>config.deadline)break;
   const old=checked.find(e=>e.providerSport===league&&[String(score.id),...(score.merged_from_event_ids||[]).map(String)].includes(e.providerEventId)),details=old?.playerResultsRequired||old?.statResultsRequired||Object.values(old?.marketInfo||{}).some(m=>['player','stat_total'].includes(m.kind));
   if(!CUP_SOURCES[league]&&!details)continue;
   const identity={...score,espn_event_id:old?.providerEspnEventId||score.espn_event_id};
   const verified=details?await readFootballDetails(identity,league,usage,config):await readRegulationScore(identity,league,usage,config);
   if(verified)regulationScores[String(score.id)]=verified;else batch.error='Marcador, participação ou estatísticas por confirmar; liquidação pendente.';
  }
  const b=normalizePropLine([],scores,league,known,config.proplineBook,regulationScores);batch.results.push(...b.results);batch.coverage.push(...b.coverage);
 }
 const prepared=[];
 for(const league of ordered){
  if(SEASONAL_COMPETITIONS.includes(league)&&u.seasonal?.entries?.[league]?.status!=='active'){
   if(u.seasonal?.entries?.[league]?.status==='inactive')batch.invalidated.push(...known.filter(e=>e.providerSport===league&&!e.result).map(e=>e.id));
   if(focus)batch.quoteRefresh={status:u.seasonal?.entries?.[league]?.status||'unconfirmed',retryAt:(u.seasonal?.at||Date.now())+(u.seasonal?.failed?900000:21600000)};continue;
  }
  if(Date.now()-(u.quoteAt[league]||0)<720000){if(focus)batch.quoteRefresh={status:'cooldown',retryAt:Math.max(u.quoteAt[league]+720000,batch.quoteRefresh.retryAt)};continue;}
  if(!canDiscover()){batch.oddsPaused=true;if(focus&&config.deadline&&Date.now()+20000>config.deadline)batch.quoteRefresh={status:'unavailable'};break;}
  if(!focus)u.cursor=(leagues.indexOf(league)+1)%leagues.length;
  if(!u.verified.includes(league)&&!scoresByLeague.has(league))await readScores(league,true);
  if(!u.verified.includes(league)){batch.oddsPaused=true;continue;}
  if(!canDiscover()){batch.oddsPaused=true;break;}
  try{
   const requested=['h2h','spreads','totals',...config.extendedMarkets&&league.startsWith('soccer_')?FOOTBALL_MARKETS:[]].join(',');
   u.quoteAt[league]=Date.now();
   const rows=await request(league+'/odds?markets='+requested+'&bookmakers='+encodeURIComponent(config.proplineBook||'betclic_pt')+'&includeBookIds=true',true);
   const normalized=normalizePropLine(rows,[],league,known,config.proplineBook);prepared.push({league,rows,normalized});successful++;
   if(focus)batch.quoteRefresh={status:'updated'};
  }catch{failed();if(focus)batch.quoteRefresh={status:'unavailable'};}
 }
 // Fetch primary prices across the batch before spending time/quota on optional
 // player identity. Failed enrichment must not erase an already validated quote.
 if(config.onPrimary&&prepared.length){
  const events=prepared.flatMap(entry=>entry.normalized.events),coverage=[...new Set([...batch.coverage,...prepared.flatMap(entry=>entry.normalized.coverage)])];
  const invalidated=[...batch.invalidated,...prepared.flatMap(entry=>known.filter(e=>e.providerSport===entry.league&&!entry.normalized.events.some(row=>row.id===e.id)).map(e=>e.id))];
  const report={...batch.marketCoverage,leagues:prepared.map(entry=>marketCoverageFor(entry.rows,entry.normalized.events,entry.league))};
  await config.onPrimary({...batch,events,coverage,invalidated,marketCoverage:report});
 }
 function marketCoverageFor(rows,events,league){return marketCoverage(rows,events,league,config.proplineBook||'betclic_pt',config.extendedMarkets);}
 for(const entry of prepared){
  const {league}=entry;
  if(config.extendedMarkets&&league.startsWith('soccer_'))try{
   const rows=await withPlayerIds(await withEspnIds(entry.rows,league),league);
   const normalized=normalizePropLine(rows,[],league,known,config.proplineBook);entry.rows=rows;entry.normalized=normalized;
  }catch{batch.error='Identidades dos mercados por confirmar; cotações principais preservadas.';}
  const b=entry.normalized;batch.events.push(...b.events);batch.coverage.push(...b.coverage);
  batch.marketCoverage.leagues.push(marketCoverageFor(entry.rows,b.events,league));
  batch.invalidated.push(...known.filter(e=>e.providerSport===league&&!b.events.some(row=>row.id===e.id)).map(e=>e.id));
 }
 if(batch.error&&!successful)throw new Error(batch.error);
 if(focus&&!batch.marketCoverage.leagues.length)delete batch.marketCoverage;
 batch.coverage=[...new Set(batch.coverage)];return batch;
}
