import {CUP_SOURCES} from '../public/competitions.js';
const FOOTBALL_SOURCES={soccer_portugal_primeira_liga:'por.1',soccer_epl:'eng.1',soccer_spain_la_liga:'esp.1',soccer_germany_bundesliga:'ger.1',soccer_italy_serie_a:'ita.1',soccer_france_ligue_one:'fra.1',soccer_netherlands_eredivisie:'ned.1',...CUP_SOURCES};
export function footballPlayers(data,row){
 const score=regulationScore(data,row);if(!score||!Array.isArray(data.rosters)||!Array.isArray(data.keyEvents))return null;
 const match=data.header.competitions.find(c=>String(c.id)===String(row.espn_event_id)),teams=['home','away'].map(side=>match.competitors.find(t=>t.homeAway===side)),rosters=teams.map(team=>data.rosters.find(r=>String(r.team?.id)===String(team.id)));
 if(rosters.some(r=>!Array.isArray(r?.roster)||r.roster.filter(p=>p.starter===true).length!==11))return null;
 const athletes=new Map(),stats=p=>Object.fromEntries((p.stats||[]).map(s=>[s.name,s.value]));
 for(const [side,roster]of rosters.entries())for(const player of roster.roster){const id=String(player.athlete?.id||'');if(!/^\d{1,12}$/.test(id)||athletes.has(id))return null;athletes.set(id,{player,side,values:stats(player),fullGoals:0,ownGoals:0,goals:0});}
 if(athletes.size>100)return null;
 const totals=[0,0],seen=new Set();
 for(const goal of data.keyEvents.filter(g=>g.scoringPlay===true&&!g.shootout)){
  if(!goal.id||seen.has(goal.id))return null;seen.add(goal.id);
  const period=goal.period?.number,side=teams.findIndex(t=>String(t.id)===String(goal.team?.id)),player=athletes.get(String(goal.participants?.[0]?.athlete?.id));
  const type=goal.type?.type,own=goal.ownGoal===true||type==='own-goal';
  if(side<0||!player||!Number.isInteger(period)||period<1||period>4||match.status.type.name==='STATUS_FULL_TIME'&&period>2||!own&&!['goal','penalty---scored','penalty-scored','penalty-goal'].includes(type)||player.side!==(own?1-side:side))return null;
  totals[side]++;if(own)player.ownGoals++;else{player.fullGoals++;if(period<=2)player.goals++;}
 }
 if(totals.some((value,i)=>value!==Number(teams[i].score)))return null;
 const players={};
 for(const [id,{player,side,values,fullGoals,ownGoals,goals}]of athletes){
  if(values.totalGoals!==fullGoals||values.ownGoals!==ownGoals)continue;
  let appeared;
  if(player.starter===true&&values.appearances===1)appeared=true;
  else if(player.starter===false&&player.subbedIn===false&&values.appearances===0&&values.subIns===0)appeared=false;
  else if(player.starter===false&&player.subbedIn===true&&values.appearances===1&&values.subIns===1){
   const entries=data.keyEvents.filter(p=>p.type?.type==='substitution'&&String(p.participants?.[0]?.athlete?.id)===id&&String(p.team?.id)===String(teams[side].id));
   if(entries.length===1&&Number.isInteger(entries[0].period?.number)&&entries[0].period.number>=1&&entries[0].period.number<=4)appeared=entries[0].period.number<=2;
  }
  if(appeared===undefined||!appeared&&goals>0)continue;
  players['espn:'+id]={appeared,goals};
 }
 return {...score,players};
}
export function footballStats(data,row){
 const score=regulationScore(data,row);if(!score)return null;
 const match=data.header.competitions.find(c=>String(c.id)===String(row.espn_event_id));
 // Aggregate AET/PEN box scores cannot establish a regulation-only statistic.
 if(match.status.type.name!=='STATUS_FULL_TIME'||!Array.isArray(data.boxscore?.teams))return {...score};
 const teams=['home','away'].map(side=>{
  const id=match.competitors.find(t=>t.homeAway===side).id,rows=data.boxscore.teams.filter(t=>String(t.team?.id)===String(id));
  return rows.length===1&&Array.isArray(rows[0].statistics)?rows[0].statistics:[];
 }),stats={};
 for(const [key,name]of Object.entries({corners:'wonCorners',shots:'totalShots',shots_on_target:'shotsOnTarget'})){
  const pair=teams.map(rows=>{const values=rows.filter(s=>s.name===name);return values.length===1&&/^\d+$/.test(values[0].displayValue)?Number(values[0].displayValue):NaN;});
  if(pair.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000))stats[key]={home:pair[0],away:pair[1]};
 }
 return {...score,...Object.keys(stats).length?{stats}:{}};
}
export function footballDetails(data,row){
 const score=footballStats(data,row);if(!score)return null;
 const players=footballPlayers(data,row);return {...score,...players?.players?{players:players.players}:{}};
}
export function regulationScore(data,row){
 if(String(data.header?.id)!==String(row.espn_event_id))return null;
 const match=data.header?.competitions?.find(c=>String(c.id)===String(row.espn_event_id));
 if(!match?.status?.type?.completed)return null;
 const home=match.competitors?.find(t=>t.homeAway==='home'),away=match.competitors?.find(t=>t.homeAway==='away');
 if(!home||!away||row.home_team_id!==`espn.soccer:${home.id}`||row.away_team_id!==`espn.soccer:${away.id}`)return null;
 const scores=[home.score,away.score].map(v=>typeof v==='string'&&/^\d+$/.test(v)?Number(v):NaN);
 if(!scores.every(v=>Number.isSafeInteger(v)&&v>=0&&v<=10000))return null;
 if(match.status.type.name==='STATUS_FULL_TIME'&&(match.status.period==null||Number.isInteger(match.status.period)&&match.status.period<=2))return {home:scores[0],away:scores[1]};
 if(!['STATUS_FINAL_AET','STATUS_FINAL_PEN'].includes(match.status.type.name)||!Array.isArray(data.keyEvents))return null;
 const full=[0,0],regular=[0,0],seen=new Set();
 for(const goal of data.keyEvents.filter(p=>p.scoringPlay===true&&!p.shootout)){
  if(!goal.id||seen.has(goal.id))continue;seen.add(goal.id);
  const period=goal.period?.number,index=String(goal.team?.id)===String(home.id)?0:String(goal.team?.id)===String(away.id)?1:-1;
  if(index<0||!Number.isInteger(period)||period<1||period>4)return null;
  full[index]++;if(period<=2)regular[index]++;
 }
 // Reject incomplete or differently attributed goal timelines instead of guessing a 90-minute score.
 if(full[0]!==scores[0]||full[1]!==scores[1])return null;
 return {home:regular[0],away:regular[1]};
}
export async function readRegulationScore(row,league,usage,config){
 if(!CUP_SOURCES[league])return null;return readSummary(row,league,usage,config,regulationScore);
}
export async function readFootballDetails(row,league,usage,config){return readSummary(row,league,usage,config,footballDetails);}
export function footballFixtures(data,league){
 if(!FOOTBALL_SOURCES[league]||!Array.isArray(data?.leagues)||!data.leagues.some(l=>l?.slug===FOOTBALL_SOURCES[league])||!Array.isArray(data.events)||data.events.length>=100)return null;
 const fixtures=[],seen=new Set();
 for(const event of data.events){
  const id=String(event?.id||''),matches=Array.isArray(event?.competitions)?event.competitions.filter(c=>String(c?.id)===id):[];if(!/^\d{1,12}$/.test(id)||matches.length!==1)continue;
  if(seen.has(id))return null;seen.add(id);const match=matches[0],type=(match.status||event.status)?.type;
  if(type?.name!=='STATUS_SCHEDULED'||type.state!=='pre'||type.completed!==false)continue;
  const teams=Array.isArray(match.competitors)?match.competitors:[],home=teams.filter(t=>t?.homeAway==='home'),away=teams.filter(t=>t?.homeAway==='away'),start=Date.parse(event.date);
  if(teams.length!==2||home.length!==1||away.length!==1||!Number.isSafeInteger(start))continue;
  if(match.date!=null&&Date.parse(match.date)!==start)continue;
  if(![home[0],away[0]].every(t=>/^\d{1,12}$/.test(String(t.id))&&String(t.team?.id)===String(t.id))||String(home[0].id)===String(away[0].id))continue;
  fixtures.push({id,start,home:`espn.soccer:${home[0].id}`,away:`espn.soccer:${away[0].id}`});
 }
 return fixtures;
}
function regulationUsage(usage){
 const day=new Date().toISOString().slice(0,10);if(usage.regulation?.day!==day)usage.regulation={day,used:0};return usage.regulation;
}
export async function readFootballEventIds(rows,league,usage,config){
 const result=new Map();if(!FOOTBALL_SOURCES[league])return result;
 const quota=regulationUsage(usage);quota.fixtures??={};const now=Date.now();
 const candidates=rows.filter(row=>!row.espn_event_id&&[row.home_team_id,row.away_team_id].every(id=>/^espn\.soccer:\d+$/.test(id||''))&&Date.parse(row.commence_time)>now&&Date.parse(row.commence_time)<=now+14*86400000);
 const day=row=>new Date(Date.parse(row.commence_time)).toISOString().slice(0,10).replaceAll('-',''),dates=[...new Set(candidates.sort((a,b)=>Date.parse(a.commence_time)-Date.parse(b.commence_time)).map(day))];let reads=0;
 for(const date of dates){
  const key=league+':'+date;let cached=quota.fixtures[key];
  if(!cached||!Array.isArray(cached.events)||!Number.isSafeInteger(cached.at)||cached.at>now||now-cached.at>=(cached.events.length?6:1)*3600000){
   if(reads>=2||quota.used>=60)continue;reads++;
   const data=await readFootballData(league,usage,config,'scoreboard?dates='+date+'&limit=100',true),events=footballFixtures(data,league);
   if(!events)continue;cached={at:Date.now(),events};quota.fixtures[key]=cached;await config.reserve?.(usage);
  }
  for(const row of candidates.filter(r=>day(r)===date)){
   const matches=cached.events.filter(e=>e.home===row.home_team_id&&e.away===row.away_team_id&&Math.abs(e.start-Date.parse(row.commence_time))<=60000);
   if(matches.length===1)result.set(String(row.id),matches[0].id);
  }
 }
 return result;
}
async function readSummary(row,league,usage,config,parse){
 if(!FOOTBALL_SOURCES[league]||!/^\d+$/.test(row.espn_event_id||''))return null;
 const data=await readFootballData(league,usage,config,'summary?event='+row.espn_event_id);try{return data?parse(data,row):null;}catch{return null;}
}
async function readFootballData(league,usage,config,path,discovery=false){
 const quota=regulationUsage(usage);
 if(quota.used>=(discovery?60:100)||quota.retryAt>Date.now()||config.deadline&&Date.now()+10000>config.deadline)return null;
 quota.used++;await config.reserve?.(usage);
 try{
  // Public ESPN endpoint, without a published compatibility guarantee; validate event/team IDs and fail closed.
  const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${FOOTBALL_SOURCES[league]}/${path}`,{signal:AbortSignal.timeout(10000)});
  if(!r.ok){if(r.status===429){const seconds=Number(r.headers.get('Retry-After'));quota.retryAt=Date.now()+(Number.isFinite(seconds)&&seconds>0?seconds:900)*1000;await config.reserve?.(usage);}return null;}
  const text=await r.text();if(Buffer.byteLength(text)>3000000)return null;return JSON.parse(text);
 }catch{return null;}
}
