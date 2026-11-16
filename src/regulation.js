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
async function readSummary(row,league,usage,config,parse){
 if(!FOOTBALL_SOURCES[league]||!/^\d+$/.test(row.espn_event_id||''))return null;
 const day=new Date().toISOString().slice(0,10);if(usage.regulation?.day!==day)usage.regulation={day,used:0};const quota=usage.regulation;
 if(quota.used>=100||quota.retryAt>Date.now())return null;
 quota.used++;await config.reserve?.(usage);
 try{
  // Public ESPN endpoint, without a published compatibility guarantee; validate event/team IDs and fail closed.
  const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${FOOTBALL_SOURCES[league]}/summary?event=${row.espn_event_id}`,{signal:AbortSignal.timeout(10000)});
  if(!r.ok){if(r.status===429){const seconds=Number(r.headers.get('Retry-After'));quota.retryAt=Date.now()+(Number.isFinite(seconds)&&seconds>0?seconds:900)*1000;await config.reserve?.(usage);}return null;}
  const text=await r.text();if(Buffer.byteLength(text)>3000000)return null;return parse(JSON.parse(text),row);
 }catch{return null;}
}
