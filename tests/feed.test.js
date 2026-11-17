import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeOdds,normalizeFeed,mergeFeed} from '../src/feed.js';import {createDemo,execute} from '../src/engine.js';import {createGroup,upgradeState} from '../src/leagues.js';
test('provider mapping retains settlement scores and excludes tennis without score support',()=>{
 const odds=[{id:'a',sport_key:'basketball_nba',sport_title:'NBA',home_team:'Boston',away_team:'LA',commence_time:new Date(Date.now()+3600000).toISOString(),bookmakers:[{last_update:new Date().toISOString(),markets:[{key:'h2h',outcomes:[{name:'Boston',price:1.8},{name:'LA',price:2.1}]},{key:'totals',outcomes:[{name:'Over',price:1.9,point:215.5},{name:'Under',price:1.9,point:215.5}]}]}]}];
 const batch=normalizeOdds(odds,[{id:'a',home_team:'Boston',away_team:'LA',completed:true,scores:[{name:'Boston',score:'110'},{name:'LA',score:'100'}]}]);assert.equal(batch.events[0].demo,false);assert.equal(batch.results[0].home,110);assert.equal(Object.keys(batch.events[0].outcomes).length,4);
 assert.throws(()=>normalizeOdds([{...odds[0],sport_key:'tennis_atp'}],[]));
});
test('normalized feed validates odds, coverage and complete result data',()=>{
 assert.throws(()=>normalizeFeed({coverage:['tennis'],events:[{id:'x',sport:'tennis',home:'A',away:'B',league:'ATP',start:Date.now()+100000,outcomes:{home:0}}],results:[]}));
 const b=normalizeFeed({coverage:['basketball'],events:[{id:'x',sport:'basketball',home:'A',away:'B',league:'NBA',start:Date.now()+100000,updated:Date.now(),outcomes:{home:2,away:2}}],results:[]});assert.equal(b.events[0].sport,'basketball');
});
test('feed merging settles bets and cannot replace locked prices',()=>{
 const s=upgradeState(createDemo());const batch=normalizeFeed({coverage:['football'],events:[{id:'r1',sport:'football',home:'A',away:'B',league:'Liga',start:Date.now()+3600000,updated:Date.now(),outcomes:{home:2,draw:3,away:3}}],results:[]});mergeFeed(s,batch);
 const g=createGroup(s,'u1',{name:'Real liga',bankroll:100000,days:30,rescueAmount:10000,rescueCount:1,rescueThreshold:100});const b=execute(s,'u1',{type:'bet',group:g.id,stake:1000,legs:[{event:'r1',outcome:'home',odds:2}]});mergeFeed(s,{events:[],results:[{event:'r1',winner:'home',home:1,away:0}],coverage:['football']});assert.equal(b.payout,2000);
});
test('same-winner score correction is surfaced instead of silently discarded',()=>{const s=upgradeState(createDemo());const b=normalizeFeed({coverage:['football'],events:[{id:'r2',sport:'football',home:'A',away:'B',league:'Liga',start:Date.now()+3600000,updated:Date.now(),outcomes:{home:2,draw:3,away:3}}],results:[]});mergeFeed(s,b);mergeFeed(s,{events:[],results:[{event:'r2',winner:'home',home:1,away:0}],coverage:['football']});mergeFeed(s,{events:[],results:[{event:'r2',winner:'home',home:3,away:0}],coverage:['football']});assert.equal(s.feed.corrections[0].home,3);});
test('result reserve remains available after the odds allocation is exhausted',async t=>{
 const {fetchBatch}=await import('../src/feed.js');const calls=[];t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response(JSON.stringify([{id:'open',completed:true,home_team:'A',away_team:'B',scores:[{name:'A',score:'100'},{name:'B',score:'90'}]}]),{status:200});});
 const usage={month:new Date().toISOString().slice(0,7),used:270,oddsUsed:270,verified:['basketball_nba'],scoreAt:{}};
 const b=await fetchBatch({key:'test-only',budget:450,leagues:['basketball_nba']},usage,[{sport:'basketball',providerSport:'basketball_nba',start:Date.now()-4*3600000}]);
 assert.equal(calls.length,1);assert(calls[0].includes('/scores/'));assert.equal(b.results[0].winner,'home');assert.equal(usage.used,272);assert.equal(b.oddsPaused,true);
});
test('unresolved real events are voided after 48h instead of stranding stakes',async()=>{
 const {expireUnresolved}=await import('../src/engine.js');const s=upgradeState(createDemo());mergeFeed(s,normalizeFeed({coverage:['football'],events:[{id:'late',sport:'football',home:'A',away:'B',league:'Liga',start:Date.now()+100000,updated:Date.now(),outcomes:{home:2,away:2}}],results:[]}));
 const g=createGroup(s,'u1',{name:'Real liga',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});const b=execute(s,'u1',{type:'bet',group:g.id,stake:1000,legs:[{event:'late',outcome:'home',odds:2}]});
 const event=s.events.find(e=>e.id==='late');event.start+=14*86400000;expireUnresolved(s,event.settlementDeadline+1);assert.equal(b.status,'void');assert.equal(s.wallets[g.id].u1.cash,100000);
});
test('scoreless feed result cannot strand a score-dependent ticket',async()=>{
 const {expireUnresolved}=await import('../src/engine.js');const s=upgradeState(createDemo());mergeFeed(s,normalizeFeed({coverage:['football'],events:[{id:'scoreless',sport:'football',home:'A',away:'B',league:'Liga',start:Date.now()+100000,updated:Date.now(),outcomes:{home:2,away:2,over:1.9},marketInfo:{over:{kind:'total',side:'over',point:2.5}}}],results:[]}));
 const g=createGroup(s,'u1',{name:'Liga real',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});const b=execute(s,'u1',{type:'bet',group:g.id,stake:1000,legs:[{event:'scoreless',outcome:'over',odds:1.9}]});
 assert.throws(()=>mergeFeed(s,{events:[],coverage:['football'],results:[{event:'scoreless',winner:'home'}]}));const ev=s.events.find(e=>e.id==='scoreless');assert.equal(ev.result,null);expireUnresolved(s,ev.settlementDeadline+1);assert.equal(b.status,'void');assert.equal(s.wallets[g.id].u1.cash,100000);
});
test('serverless feed persists credit reservations before requests and rotates bounded batches',async t=>{
 const {fetchBatch}=await import('../src/feed.js');const steps=[];
 t.mock.method(globalThis,'fetch',async url=>{steps.push('fetch');assert.equal(steps.at(-2),'reserve');return new Response('[]');});
 const usage={};const config={key:'test-only',budget:450,leagues:['basketball_nba','soccer_epl'],reserve:async value=>{assert(value.used>0);steps.push('reserve');}};
 await fetchBatch({...config,deadline:Date.now()+19000},usage);assert.equal(steps.length,0);
 await fetchBatch(config,usage);assert.equal(usage.used,10);assert.equal(steps.length,8);
 const failed={};t.mock.method(globalThis,'fetch',async()=>{throw new Error('network');});await assert.rejects(()=>fetchBatch(config,failed));assert.equal(failed.used,4);
});
test('Odds API results survive quote failure and removed league configuration',async t=>{
 const {fetchBatch}=await import('../src/feed.js');const pending={id:'odds:old',sport:'basketball',providerSport:'basketball_nba',start:Date.now()-4*3600000};
 t.mock.method(globalThis,'fetch',async url=>new Response(String(url).includes('/scores/')?JSON.stringify([{id:'old',completed:true,home_team:'A',away_team:'B',scores:[{name:'A',score:'100'},{name:'B',score:'90'}]}]):'{}',{status:String(url).includes('/scores/')?200:503}));
 const batch=await fetchBatch({key:'fake',budget:450,leagues:['soccer_epl']},{},[pending]);assert.equal(batch.results[0].event,pending.id);assert(batch.error);
});
test('successful empty Odds API snapshot closes disappeared events',async t=>{
 const {fetchBatch}=await import('../src/feed.js');const event={id:'odds:gone',sport:'basketball',providerSport:'basketball_nba',updated:Date.now()};
 t.mock.method(globalThis,'fetch',async()=>new Response('[]'));
 const batch=await fetchBatch({key:'fake',budget:450,leagues:['basketball_nba'],knownEvents:[event]},{});assert(batch.invalidated.includes(event.id));
});
