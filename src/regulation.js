import {CUP_SOURCES} from '../public/competitions.js';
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
 if(!CUP_SOURCES[league]||!/^\d+$/.test(row.espn_event_id||''))return null;
 const day=new Date().toISOString().slice(0,10);if(usage.regulation?.day!==day)usage.regulation={day,used:0};const quota=usage.regulation;
 if(quota.used>=100||quota.retryAt>Date.now())return null;
 quota.used++;await config.reserve?.(usage);
 try{
  // Public ESPN endpoint, without a published compatibility guarantee; validate event/team IDs and fail closed.
  const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${CUP_SOURCES[league]}/summary?event=${row.espn_event_id}`,{signal:AbortSignal.timeout(10000)});
  if(!r.ok){if(r.status===429){const seconds=Number(r.headers.get('Retry-After'));quota.retryAt=Date.now()+(Number.isFinite(seconds)&&seconds>0?seconds:900)*1000;await config.reserve?.(usage);}return null;}
  const text=await r.text();if(Buffer.byteLength(text)>3000000)return null;return regulationScore(JSON.parse(text),row);
 }catch{return null;}
}
