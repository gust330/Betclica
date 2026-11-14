import {createHash} from 'node:crypto';

const ruleHash=m=>createHash('sha256').update(m.rules_primary+'\0'+(m.rules_secondary||'')).digest('hex');
function units(value){if(typeof value!=='string'||!/^\d{1,10}(?:\.\d{1,4})?$/.test(value))return null;const [whole,fraction='']=value.split('.'),n=Number(whole)*10000+Number(fraction.padEnd(4,'0'));return Number.isSafeInteger(n)?n:null;}
const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
const matches=(m,event,player)=>m?.event_ticker===event&&m.market_type==='binary'&&m.custom_strike?.tennis_competitor===player&&typeof m.rules_primary==='string'&&m.rules_primary.length>0&&m.rules_primary.length<=20000&&(m.rules_secondary==null||typeof m.rules_secondary==='string'&&m.rules_secondary.length<=20000);

// Pure native schema validation; transport, quota and entry checks live in kalshi-feed.js.
export function normalizeKalshiEvent(event,milestone,live,observedAt,now=Date.now()){
 try{
  const series={KXATPMATCH:'ATP',KXWTAMATCH:'WTA'},tour=series[event.series_ticker],ticker=event.event_ticker,details=milestone.details,start=Date.parse(milestone.start_date);
  if(!uuid(milestone.id)||!tour||typeof ticker!=='string'||!ticker.startsWith(event.series_ticker+'-')||!/^KX(?:ATP|WTA)MATCH-[A-Z0-9-]{1,100}$/.test(ticker)||details.tour!==tour||details.main_game_event_ticker!==ticker||milestone.type!=='tennis_tournament_singles'||live.type!==milestone.type||live.milestone_id!==milestone.id||live.details.status!=='not_started')return null;
  const ids=[details.first_competitor_id,details.second_competitor_id].sort();
  const liveIds=[live.details.competitor1_id,live.details.competitor2_id].sort();
  if(!ids.every(uuid)||ids[0]===ids[1]||liveIds.some((id,i)=>id!==ids[i])||!Number.isSafeInteger(start)||start<=now+60000||!Number.isSafeInteger(observedAt)||now-observedAt>30000||observedAt>now+60000||!Array.isArray(event.markets)||event.markets.length!==2)return null;
  const markets=ids.map(id=>event.markets.find(m=>m.custom_strike?.tennis_competitor===id)),outcomes={},contracts={},sourceRules={};
  for(const [i,side]of ['home','away'].entries()){
   const m=markets[i];if(!matches(m,ticker,ids[i])||m.status!=='active'||typeof m.ticker!=='string'||!m.ticker.startsWith(ticker+'-')||!/^[-A-Z0-9]{1,160}$/.test(m.ticker)||typeof m.yes_sub_title!=='string'||!m.yes_sub_title.trim()||m.yes_sub_title.length>100)return null;
   const price=units(m.yes_ask_dollars),size=units(m.yes_ask_size_fp);if(price===null||price<=0||price>=10000||size===null||size<=0)return null;
   const odds=Math.floor(1000000/price)/100;if(odds<=1||odds>1000)return null;
   sourceRules[side]={primary:m.rules_primary,secondary:m.rules_secondary||''};outcomes[side]=odds;contracts[side]={ticker:m.ticker,participant:ids[i],rulesHash:ruleHash(m)};
  }
  if(contracts.home.ticker===contracts.away.ticker)return null;
  return {id:'kalshi:'+ticker,sport:'tennis',league:(tour+' · '+String(details.tournament_name||'Singulares')).slice(0,100),home:markets[0].yes_sub_title,away:markets[1].yes_sub_title,start,updated:observedAt,outcomes,provider:'kalshi',providerEventId:ticker,providerHomeId:ids[0],providerAwayId:ids[1],milestoneId:milestone.id,contracts,sourceRules,tennisRule:'kalshi-match-winner-v1'};
 }catch{return null;}
}
export function normalizeKalshiResult(event,markets){
 try{
  if(event.provider!=='kalshi'||event.tennisRule!=='kalshi-match-winner-v1'||!Array.isArray(markets))return null;
  const rows=['home','away'].map(side=>{const c=event.contracts[side],found=markets.filter(m=>m.ticker===c.ticker);if(found.length!==1)return null;const m=found[0];return matches(m,event.providerEventId,c.participant)&&m.status==='finalized'&&ruleHash(m)===c.rulesHash?m:null;});
  if(rows.some(row=>!row))return null;const values=rows.map(m=>units(m.settlement_value_dollars));if(values.some(v=>v===null||v>10000))return null;
  const result=winner=>({event:event.id,winner});
  if(rows.every(m=>m.result==='scalar'))return values[0]+values[1]===10000?result('void'):null;
  if(rows.some((m,i)=>!['yes','no'].includes(m.result)||values[i]!== (m.result==='yes'?10000:0)))return null;
  if(rows.every(m=>m.result==='no'))return result('void');if(rows[0].result===rows[1].result)return null;
  return result(rows[0].result==='yes'?'home':'away');
 }catch{return null;}
}
