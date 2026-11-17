import test from 'node:test';
import assert from 'node:assert/strict';
import {footballFixtures,readFootballEventIds,readFootballDetails} from '../src/regulation.js';
import {confirmedPlayerId,fetchPropLine} from '../src/propline.js';
import {fetchBatch,mergeFeed} from '../src/feed.js';
import {createDemo,execute,pendingEvents} from '../src/engine.js';
import {upgradeState,createGroup} from '../src/leagues.js';

const league='soccer_portugal_primeira_liga',home='espn.soccer:437',away='espn.soccer:2250';
const day=()=>new Date().toISOString().slice(0,10);
const start=()=>new Date(Date.now()+86400000).toISOString();
const teams=()=>[{id:'437',homeAway:'home',team:{id:'437'}},{id:'2250',homeAway:'away',team:{id:'2250'}}];
function scoreboard(date=start()){
 return {leagues:[{slug:'por.1'}],events:[{id:'401885387',date,competitions:[{id:'401885387',date,status:{type:{name:'STATUS_SCHEDULED',state:'pre',completed:false}},competitors:teams()}]}]};
}
const row=(date=start())=>({id:'derby',commence_time:date,home_team_id:home,away_team_id:away});
const directory=(players=[{player_id:'espn:100',name:'Canonical Player',known_names:['Fábio Player']}])=>({sport_key:league,search:'Fabio Player',players});
const config={proplineKey:'test-only',proplineBook:'bovada',proplineLeagues:[league],proplineFocus:league,extendedMarkets:true};
function odds(date=start(),names=['Fábio Player']){
 const stamp=new Date(Date.now()).toISOString();return {...row(date),home_team:'FC Porto',away_team:'Sporting CP',bookmakers:[{key:'bovada',markets:[{key:'h2h',last_update:stamp,outcomes:[{name:'FC Porto',price:100},{name:'Sporting CP',price:200},{name:'Draw',price:250}]},{key:'anytime_goal_scorer',last_update:stamp,outcomes:names.map(name=>({name,price:130,player_id:null}))},{key:'total_corners',last_update:stamp,outcomes:[{name:'Over',point:9.5,price:100}]}]}]};
}
function mockProvider(t,source,usage,{ids=[],players=directory(),board=scoreboard(source.commence_time),status=200}={}){
 const calls=[];
 t.mock.method(globalThis,'fetch',async url=>{
  url=String(url);calls.push(url);
  if(url.includes('site.api.espn.com')){assert(usage.regulation.used>0,'ESPN quota reserved before networking');return new Response(JSON.stringify(board));}
  assert(usage.propline.used>0,'Provider quota reserved before networking');
  if(url.includes('/players?'))return new Response(JSON.stringify(players),{status});
  return new Response(JSON.stringify(url.includes('/scores')?[]:url.endsWith('/ids')?ids:source?[structuredClone(source)]:[]));
 });return calls;
}

test('scheduled fixtures require exact league, canonical teams, competition and pre-match status',()=>{
 const data=scoreboard('2026-11-29T20:30:00Z');
 assert.deepEqual(footballFixtures(data,league),[{id:'401885387',start:Date.parse('2026-11-29T20:30:00Z'),home,away}]);
 assert.equal(footballFixtures(data,'soccer_epl'),null);
 for(const mutate of [d=>d.events[0].competitions[0].id='9',d=>d.events[0].competitions[0].competitors[0].team.id='9',d=>d.events[0].competitions[0].date='2026-11-30T20:30:00Z',d=>d.events[0].competitions[0].status.type.name='STATUS_CANCELED',d=>d.events[0].competitions[0].status.type.state='in',d=>d.events[0].competitions[0].status.type.completed=true]){
  const broken=structuredClone(data);mutate(broken);assert.deepEqual(footballFixtures(broken,league),[]);
 }
 const duplicate=structuredClone(data);duplicate.events.push(duplicate.events[0]);assert.equal(footballFixtures(duplicate,league),null);
 assert.equal(footballFixtures({...data,events:Array(100).fill(data.events[0])},league),null);
 for(const bad of [null,{},[],{leagues:{}},{leagues:[null],events:[]},{leagues:[{slug:'por.1'}],events:[null,{id:'1',competitions:{}},{id:'2',competitions:[{id:'2',competitors:{}}]}]}])assert.doesNotThrow(()=>footballFixtures(bad,league));
});

test('schedule discovery joins unique ordered team IDs and kickoff within 60 seconds; caches once',async t=>{
 const source=row(),usage={},calls=mockProvider(t,source,usage),reserve=[];
 const settings={reserve:async u=>reserve.push(u.regulation.used)};
 assert.equal((await readFootballEventIds([source],league,usage,settings)).get('derby'),'401885387');
 await readFootballEventIds([source],league,usage,settings);assert.equal(calls.length,1);assert(reserve[0]===1);
 for(const changed of [{...source,home_team_id:away,away_team_id:home},{...source,commence_time:new Date(Date.parse(source.commence_time)+61000).toISOString()},{...source,home_team_id:null},{...source,espn_event_id:'99'}])assert.equal((await readFootballEventIds([changed],league,usage,settings)).size,0);
 const ambiguous=scoreboard(source.commence_time);ambiguous.events.push({...structuredClone(ambiguous.events[0]),id:'999',competitions:[{...structuredClone(ambiguous.events[0].competitions[0]),id:'999'}]});
 const other={};t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify(ambiguous)));
 assert.equal((await readFootballEventIds([source],league,other,{})).size,0);
});

test('schedule discovery caps dates, preserves result reserve, honors backoff and deadline, fails closed',async t=>{
 const source=row(),rows=Array.from({length:4},(_,i)=>({...source,id:String(i),commence_time:new Date(Date.parse(source.commence_time)+i*86400000).toISOString()})),usage={};let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response(JSON.stringify(scoreboard(source.commence_time)));});
 await readFootballEventIds(rows,league,usage,{});assert.equal(calls,2);
 for(const [quota,settings]of [[{used:60},{}],[{used:0,retryAt:Date.now()+60000},{}],[{used:0},{deadline:Date.now()+5000}]])await readFootballEventIds([source],league,{regulation:{day:day(),...quota}},settings);
 assert.equal(calls,2);
 assert.equal((await readFootballEventIds([{...source,commence_time:new Date(Date.now()+15*86400000).toISOString()}],league,{},{})).size,0);assert.equal(calls,2);
 t.mock.method(globalThis,'fetch',async()=>new Response('{}',{status:429,headers:{'Retry-After':'30'}}));const throttled={};await readFootballEventIds([source],league,throttled,{});assert(throttled.regulation.retryAt>Date.now());
 t.mock.method(globalThis,'fetch',async()=>new Response('{bad json'));assert.equal((await readFootballEventIds([source],league,{},{})).size,0);
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({header:{id:'1',competitions:{}}})));assert.equal(await readFootballDetails({...source,espn_event_id:'1'},league,{},{}),null);
});

test('player aliases require a unique provider-confirmed full match, valid ID and complete response',()=>{
 assert.equal(confirmedPlayerId(directory(),league,'  FÁBIO   Player '),'espn:100');
 assert.equal(confirmedPlayerId(directory(),league,'Player'),null);
 assert.equal(confirmedPlayerId(directory(),league,'F. Player'),null);
 for(const broken of [null,{},directory([{player_id:null,name:'Fabio Player'}]),directory([{player_id:'espn:100',name:'Fabio Player'},{player_id:'espn:101',known_names:['Fabio Player']}]),directory([{player_id:'espn:100',name:'Fabio Player'},{player_id:null,name:'Fabio Player'}]),directory([{player_id:'mlb:100',name:'Fabio Player'}]),{...directory(),sport_key:'soccer_epl'},{...directory(),search:'Different Player'},directory(Array(100).fill(directory().players[0]))])assert.equal(confirmedPlayerId(broken,league,'Fabio Player'),null);
});

test('prematch schedule and free player aliases expose fresh scorer/stat quotes without changing prices',async t=>{
 const source=odds(),usage={},calls=mockProvider(t,source,usage);
 const batch=await fetchPropLine(config,usage),event=batch.events[0];
 assert.equal(event.providerEspnEventId,'401885387');assert.equal(event.outcomes['player:espn:100:goals:over:0.5'],2.3);assert.equal(event.quoteUpdated['player:espn:100:goals:over:0.5'],Date.parse(source.bookmakers[0].markets[1].last_update));assert.equal(batch.marketCoverage.leagues[0].available.players,1);assert.equal(batch.marketCoverage.leagues[0].available.stats,1);
 await fetchPropLine({...config,knownEvents:[event]},usage);assert.equal(calls.filter(u=>u.includes('/players?')).length,1);assert.equal(calls.filter(u=>u.includes('site.api.espn.com')).length,1);assert(!calls.some(u=>/\/results|\/sgp/.test(u)));
});

test('a discovered scorer identity stays frozen through placement and late free-result settlement',async t=>{
 const source=odds(),usage={};mockProvider(t,source,usage);
 const s=upgradeState(createDemo());s.events=[];const group=createGroup(s,'u1',{name:'Identity regression',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});
 mergeFeed(s,await fetchBatch({...config,provider:'propline'},usage));const event=s.events[0];
 const bet=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'player:espn:100:goals:over:0.5',odds:2.3}]});
 assert.equal(bet.legs[0].market.playerId,'espn:100');event.start=Date.now()-3600000;event.outcomes={home:2,draw:3,away:4};event.marketInfo={};usage.propline.scoreAt={};
 const roster=side=>Array.from({length:12},(_,i)=>({athlete:{id:String(side*100+i)},starter:i<11,subbedIn:false,stats:[{name:'appearances',value:i<11?1:0},{name:'subIns',value:0},{name:'totalGoals',value:side===1&&i===0?1:0},{name:'ownGoals',value:0}]}));
 const summary={header:{id:'401885387',competitions:[{id:'401885387',status:{type:{completed:true,name:'STATUS_FULL_TIME'}},competitors:teams().map((team,i)=>({...team,score:i===0?'1':'0'}))}]},rosters:[{team:{id:'437'},roster:roster(1)},{team:{id:'2250'},roster:roster(2)}],keyEvents:[{id:'g1',scoringPlay:true,type:{type:'goal'},team:{id:'437'},period:{number:1},participants:[{athlete:{id:'100'}}]}]};
 t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).includes('site.api.espn.com')?summary:String(url).includes('/scores')?[{...row(source.commence_time),status:'final',home_score:1,away_score:0}]:[])));
 const batch=await fetchBatch({...config,provider:'propline',knownEvents:[event]},usage,pendingEvents(s));mergeFeed(s,batch);mergeFeed(s,batch);
 assert.equal(bet.status,'won');assert.equal(bet.payout,2300);assert.equal(s.wallets[group.id].u1.cash,101300);assert.equal(event.providerEspnEventId,'401885387');
});

test('unconfirmed aliases, provider failures and explicit malformed IDs preserve ordinary quotes',async t=>{
 for(const options of [{players:directory([])},{status:503},{players:{sport_key:'wrong',players:[]}}]){
  const source=odds(),usage={},calls=mockProvider(t,source,usage,options),batch=await fetchPropLine(config,usage);
  assert(batch.events[0].outcomes.home);assert.equal(batch.marketCoverage.leagues[0].available.players,0);assert.equal(batch.marketCoverage.leagues[0].missingPlayerIds,1);
  await fetchPropLine(config,usage);assert.equal(calls.filter(u=>u.includes('/players?')).length,1);
 }
 const source=odds();source.bookmakers[0].markets[1].outcomes[0].player_id='other:100';const usage={},calls=mockProvider(t,source,usage);const batch=await fetchPropLine(config,usage);assert(batch.events[0].outcomes.home);assert.equal(batch.marketCoverage.leagues[0].available.players,0);assert(!calls.some(u=>u.includes('/players?')));
});

test('ambiguous event crosswalks never fall back to schedule or player lookup',async t=>{
 const source=odds(),usage={},ids=[{...row(),espn_event_id:'1'},{...row(),espn_event_id:'2'}],calls=mockProvider(t,source,usage,{ids});
 const batch=await fetchPropLine(config,usage);assert(batch.events[0].outcomes.home);assert.equal(batch.marketCoverage.leagues[0].available.players,0);assert.equal(batch.marketCoverage.leagues[0].missingPlayerIds,1);assert.equal(batch.marketCoverage.leagues[0].missingMatchIds,1);assert(!calls.some(u=>u.includes('site.api.espn.com')||u.includes('/players?')));
});

test('player discovery stays bounded and cannot spend the reserved result budget',async t=>{
 const source=odds(start(),['One Player','Two Player','Three Player']),usage={},calls=mockProvider(t,source,usage,{players:directory([])});
 await fetchPropLine(config,usage);assert.equal(calls.filter(u=>u.includes('/players?')).length,2);
 const limited={propline:{day:day(),used:10,oddsUsed:11,verified:[league]}},limitedCalls=mockProvider(t,source,limited);
 await fetchPropLine({...config,proplineBudget:20},limited);assert.equal(limited.propline.oddsUsed,12);assert(!limitedCalls.some(u=>u.includes('/players?')));
});

test('negative player lookups expire, cached positives survive and UTC rollover resets usage',async t=>{
 t.mock.method(Date,'now',()=>Date.parse(day()+'T12:00:00Z'));
 const source=odds(),usage={};let calls=mockProvider(t,source,usage,{players:directory([])});
 await fetchPropLine(config,usage);const key=league+':fabio player';assert.equal(usage.propline.playerIds[key].id,null);
 usage.propline.playerIds[key].at-=3600001;usage.propline.quoteAt={};calls=mockProvider(t,source,usage);assert.equal((await fetchPropLine(config,usage)).marketCoverage.leagues[0].available.players,1);assert.equal(calls.filter(u=>u.includes('/players?')).length,1);
 const used=usage.propline.used;usage.propline.day='2000-01-01';usage.propline.quoteAt[league]-=720001;usage.regulation.day='2000-01-01';calls=mockProvider(t,source,usage);await fetchPropLine(config,usage);assert.equal(usage.propline.day,day());assert(usage.propline.used<=used);assert.equal(calls.filter(u=>u.includes('/players?')).length,1);assert.equal(usage.regulation.used,1);
});

test('global player lookup limit applies across leagues',async t=>{
 t.mock.method(Date,'now',()=>Date.parse(day()+'T12:00:00Z'));
 const leagues=[league,'soccer_epl','soccer_spain_la_liga'],usage={propline:{day:day(),used:0,oddsUsed:0,verified:leagues}},source=odds(start(),['One Player','Two Player','Three Player']);source.espn_event_id='401885387';let reads=0;
 t.mock.method(globalThis,'fetch',async url=>{url=String(url);if(url.includes('/players?')){reads++;return new Response(JSON.stringify(directory([])));}return new Response(JSON.stringify(url.includes('/scores')?[]:[structuredClone(source)]));});
 await fetchPropLine({...config,proplineFocus:undefined,proplineLeagues:leagues},usage);assert.equal(reads,4);
});
