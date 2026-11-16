import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchPropLine,propLineDiscoveryLimit} from '../src/propline.js';
import {COMPETITION_NAMES,SEASONAL_COMPETITIONS,EUROPEAN_COMPETITIONS,DEFAULT_COMPETITIONS} from '../public/competitions.js';

const leagues=Object.keys(COMPETITION_NAMES).filter(k=>(k.startsWith('soccer_')||k==='basketball_nba')&&!SEASONAL_COMPETITIONS.includes(k));
const day=new Date().toISOString().slice(0,10),midnight=Date.parse(day+'T00:00:00Z');
const config={proplineKey:'test-only',proplineBook:'bovada',proplineLeagues:leagues,proplineBudget:900};

test('discovery allowance spreads remaining capacity across UTC slots and respects lower provider caps',()=>{
 assert.equal(propLineDiscoveryLimit({oddsUsed:0},900,midnight),5);
 assert.equal(propLineDiscoveryLimit({oddsUsed:360},900,midnight+12*3600000),363);
 assert.equal(propLineDiscoveryLimit({oddsUsed:530},900,midnight+86400000-720000),540);
 assert.equal(propLineDiscoveryLimit({oddsUsed:540},900,midnight),540);
 assert.equal(propLineDiscoveryLimit({oddsUsed:0,limit:200},900,midnight),1);
 assert.equal(propLineDiscoveryLimit({oddsUsed:130,limit:200},900,midnight),120);
 assert.equal(propLineDiscoveryLimit({oddsUsed:0},900,midnight+86400000),5,'A new UTC day has 120 slots again');
});

test('eleven competitions rotate over a full day without spending discovery before the final refresh',async t=>{
 let clock=midnight;const usage={},calls=[];t.mock.method(Date,'now',()=>clock);
 t.mock.method(globalThis,'fetch',async url=>{assert(usage.propline.used>0);calls.push({at:clock,url:String(url)});return new Response('[]');});
 for(let slot=0;slot<120;slot++){
  clock=midnight+slot*720000;const before=usage.propline?.oddsUsed||0;
  const batch=await fetchPropLine(config,usage);assert(batch.oddsPaused);
  for(let i=0;i<leagues.length&&usage.propline.oddsUsed<usage.propline.discoveryWindow.limit;i++){
   const league=leagues.find(l=>usage.propline.quoteAt[l]!==clock);if(!league)break;await fetchPropLine({...config,proplineFocus:league},usage);
  }
  assert(usage.propline.oddsUsed>before,'Every slot retains discovery capacity');
  if(slot<119)assert(usage.propline.oddsUsed<540);
 }
 assert.equal(usage.propline.oddsUsed,540);assert.equal(usage.propline.used,540,'Eleven initial coverage checks share discovery capacity with 529 bulk odds requests');
 const queried=leagues.map(league=>calls.filter(c=>c.url.includes('/'+league+'/odds')));
 assert(queried.every(rows=>rows.length>=20),'Background rotation survives focused demand without league starvation');
 for(let slot=0;slot<120;slot++)assert(calls.filter(c=>c.at===midnight+slot*720000&&c.url.includes('/odds')).length<=5);
 const pending={id:'propline:basketball_euroleague:accepted',providerEventId:'accepted',providerSport:'basketball_euroleague',home:'Home',away:'Away',start:clock-3600000};const resultCalls=[];
 t.mock.method(globalThis,'fetch',async url=>{resultCalls.push(String(url));return new Response(JSON.stringify([{id:'accepted',home_team:'Home',away_team:'Away',status:'final',home_score:90,away_score:80}]));});
 const batch=await fetchPropLine({...config,pendingEvents:[pending]},usage);
 assert.equal(batch.results[0].event,pending.id);assert.equal(batch.results[0].winner,'home');assert.equal(resultCalls.length,1);assert(resultCalls[0].includes('/scores'));assert.equal(usage.propline.oddsUsed,540);
});

test('quota headers reducing the cap stop discovery within the same refresh',async t=>{
 const usage={propline:{day,used:0,oddsUsed:0,verified:leagues}},calls=[];t.mock.method(Date,'now',()=>midnight);
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response('[]',{headers:{'X-Daily-Limit':'2'}});});
 await fetchPropLine(config,usage);assert.equal(calls.length,1);assert.equal(usage.propline.oddsUsed,1);assert.equal(usage.propline.used,1);
});

test('ID maps and player lookups share the paced discovery allowance with league odds',async t=>{
 const selected=leagues.slice(0,2),usage={propline:{day,used:0,oddsUsed:0,verified:selected}},calls=[];t.mock.method(Date,'now',()=>midnight);
 t.mock.method(globalThis,'fetch',async url=>{
  url=String(url);if(url.includes('site.api.espn.com'))return new Response('{}');calls.push(url);const league=selected.find(l=>url.includes('/'+l+'/'));
  if(url.includes('/scores'))return new Response('[]');
  if(url.endsWith('/ids'))return new Response(JSON.stringify([{id:'match',espn_event_id:'100',home_team_id:'espn.soccer:1',away_team_id:'espn.soccer:2'}]));
  if(url.includes('/players?'))return new Response(JSON.stringify({sport_key:league,search:new URL(url).searchParams.get('search'),players:[]}));
  return new Response(JSON.stringify([{id:'match',home_team:'Home',away_team:'Away',home_team_id:'espn.soccer:1',away_team_id:'espn.soccer:2',commence_time:new Date(midnight+3600000).toISOString(),bookmakers:[{key:'bovada',markets:[{key:'h2h',last_update:new Date(midnight).toISOString(),outcomes:[{name:'Home',price:100},{name:'Away',price:200},{name:'Draw',price:250}]},{key:'anytime_goal_scorer',last_update:new Date(midnight).toISOString(),outcomes:[{name:'One Player',price:130},{name:'Two Player',price:130}]}]}]}]));
 });
 const batch=await fetchPropLine({...config,proplineLeagues:selected,proplineFocus:selected[0],extendedMarkets:true},usage);
 const second=await fetchPropLine({...config,proplineLeagues:selected,proplineFocus:selected[1],extendedMarkets:true},usage);
 assert.equal(usage.propline.oddsUsed,5);assert.equal(calls.filter(u=>!u.includes('/scores')).length,5);assert.equal(calls.filter(u=>u.endsWith('/ids')).length,1);assert.equal(calls.filter(u=>u.includes('/players?')).length,2);assert.equal(batch.events.length,1);assert.equal(second.events.length,1);assert(batch.events[0].outcomes.home&&second.events[0].outcomes.home);
});

test('unavailable new competitions cannot consume the accepted-result reserve',async t=>{
 let clock=midnight;const usage={};t.mock.method(Date,'now',()=>clock);
 t.mock.method(globalThis,'fetch',async()=>new Response('{}',{status:500}));
 for(let slot=0;slot<120;slot++){clock=midnight+slot*720000;await assert.rejects(()=>fetchPropLine(config,usage),/PropLine/);}
 assert(usage.propline.used<=540);assert.equal(usage.propline.oddsUsed,usage.propline.used);assert.equal(usage.propline.verified.length,0);
 const pending={id:'propline:basketball_euroleague:accepted',providerEventId:'accepted',providerSport:'basketball_euroleague',home:'Home',away:'Away',start:clock-3600000};
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify([{id:'accepted',home_team:'Home',away_team:'Away',status:'final',home_score:90,away_score:80}])));
 const before=usage.propline.used;usage.propline.discoveryWindow.backgroundLimit=usage.propline.oddsUsed;
 const batch=await fetchPropLine({...config,pendingEvents:[pending]},usage);assert.equal(batch.results[0].winner,'home');assert.equal(usage.propline.used,before+1);assert.equal(usage.propline.oddsUsed,before);
});

test('observed use by another client stops further requests at the configured account ceiling',async t=>{
 const usage={propline:{day,used:0,oddsUsed:0,verified:leagues}},calls=[];
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response('[]',{headers:{'X-Daily-Used':'900','X-Daily-Limit':'1000'}});});
 await fetchPropLine(config,usage);assert.equal(calls.length,1);assert.equal(usage.propline.used,900);
});

test('stale Portugal, Champions League and NBA prices refresh before slow optional identity discovery',async t=>{
 const base=midnight+23*3600000,selected=EUROPEAN_COMPETITIONS.filter(l=>!SEASONAL_COMPETITIONS.includes(l));let clock=base;const reads=[];
 t.mock.method(Date,'now',()=>clock);
 const known=DEFAULT_COMPETITIONS.map(league=>({id:'propline:'+league+':match',provider:'propline',providerEventId:league+'-match',providerSport:league,sport:league.startsWith('soccer')?'football':'basketball',home:'Home',away:'Away',start:base+3600000,updated:base-3600000,outcomes:{home:2,draw:3,away:4},marketInfo:{}}));
 const usage={propline:{day,used:0,oddsUsed:0,verified:selected,cursor:1}};
 t.mock.method(globalThis,'fetch',async url=>{
  url=String(url);if(url.includes('site.api.espn.com'))return new Response('{}');
  const league=new URL(url).pathname.split('/')[3];
  if(url.includes('/odds?')){clock+=1000;reads.push(league);return new Response(JSON.stringify([{id:league+'-match',home_team:'Home',away_team:'Away',home_team_id:'espn.soccer:1',away_team_id:'espn.soccer:2',commence_time:new Date(base+3600000).toISOString(),bookmakers:[{key:'bovada',markets:[{key:'h2h',last_update:new Date(clock).toISOString(),outcomes:[{name:'Home',price:100},{name:'Away',price:200},...league.startsWith('soccer')?[{name:'Draw',price:250}]:[]]},{key:'anytime_goal_scorer',last_update:new Date(clock).toISOString(),outcomes:[{name:'Player',price:150,player_id:'espn:100'}]}]}]}]));}
  if(url.endsWith('/ids'))clock+=12000;
  return new Response('[]');
 });
 const batch=await fetchPropLine({...config,proplineLeagues:selected,knownEvents:known,extendedMarkets:true,deadline:base+40000},usage);
 for(const league of DEFAULT_COMPETITIONS)assert(batch.events.some(e=>e.providerSport===league),'Retain fresh primary quotes for '+league);
 assert.deepEqual(reads.slice(0,3).sort(),DEFAULT_COMPETITIONS.slice().sort());assert.equal(new Set(reads).size,selected.length,'Optional lookups cannot consume the deadline before core odds');
});
