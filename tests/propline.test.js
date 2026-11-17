import test from 'node:test';import assert from 'node:assert/strict';
import {normalizePropLine,fetchPropLine} from '../src/propline.js';
const league='basketball_nba',now=Date.now();
const row=()=>({id:'42',sport_key:league,home_team:'Home',away_team:'Away',home_team_id:'h',away_team_id:'a',commence_time:new Date(now+3600000).toISOString(),bookmakers:[{key:'betclic_pt',markets:[{key:'h2h',last_update:new Date(now).toISOString(),outcomes:[{name:'Book home',price:-150},{name:'Book away',price:130}]},{key:'totals',team:'Home',last_update:new Date(now).toISOString(),outcomes:[{name:'Over',point:100.5,price:-110}]}]}]});
test('PropLine converts American prices and excludes unsafe market types',()=>{const r=row();const b=normalizePropLine([r],[],league);assert.equal(b.events[0].outcomes.home,1+100/150);assert.equal(b.events[0].outcomes.away,2.3);assert.equal(Object.keys(b.events[0].outcomes).length,2);r.bookmakers[0].markets[0].suspended_at=new Date().toISOString();assert.equal(normalizePropLine([r],[],league).events.length,0);});
test('merged IDs and orientation preserve the accepted event identity',()=>{const r=row();r.merged_from_event_ids=['old'];const old={id:'propline:basketball_nba:old',providerEventId:'old',providerSport:league,home:'Away',away:'Home',providerHomeId:'a',providerAwayId:'h'};const b=normalizePropLine([r],[{...r,status:'final',home_score:100,away_score:90}],league,[old]);assert.equal(b.events[0].id,old.id);assert.equal(b.events[0].outcomes.home,2.3);assert.equal(b.results[0].winner,'away');assert.equal(b.results[0].home,90);assert.equal(normalizePropLine([],[{...r,status:'expired'}],league).results.length,0);});
test('daily quota is reserved before network calls, headers reconciled and 429 respected',async t=>{const NativeDate=Date;let clock=now;globalThis.Date=class extends NativeDate{constructor(...args){super(...args.length?args:[clock]);}static now(){return clock;}};t.after(()=>{globalThis.Date=NativeDate;});const usage={},calls=[];t.mock.method(globalThis,'fetch',async(url,options)=>{assert(usage.propline.used>0);assert.equal(options.headers['X-API-Key'],'test-only');calls.push(String(url));return new Response(JSON.stringify(calls.length===1?[]:[row()]),{headers:{'X-Daily-Used':String(calls.length+20),'X-Daily-Limit':'1000'}});});const batch=await fetchPropLine({proplineKey:'test-only',proplineLeagues:[league],proplineBudget:900,reserve:async()=>{}},usage);assert.equal(batch.events.length,1);assert.equal(usage.propline.used,22);assert.equal(calls.length,2);
 clock+=780000;
 t.mock.method(globalThis,'fetch',async()=>new Response('{}',{status:429,headers:{'Retry-After':'3600','X-Daily-Remaining':'0'}}));await assert.rejects(()=>fetchPropLine({proplineKey:'test-only',proplineLeagues:[league],proplineBudget:900},usage));assert(usage.propline.retryAt>Date.now());const b=await fetchPropLine({proplineKey:'test-only',proplineLeagues:[league],proplineBudget:900},usage);assert.equal(b.events.length,0);assert.equal(b.oddsPaused,true);
});
test('unverified sports and empty or invalid budgets make no requests',async()=>{await assert.rejects(()=>fetchPropLine({proplineKey:'test-only',proplineLeagues:['tennis'],proplineBudget:900},{}));await assert.rejects(()=>fetchPropLine({proplineKey:'test-only',proplineLeagues:[league],proplineBudget:NaN},{}));});
test('PropLine feed integrates with locked ticket settlement and suspends removed markets',async t=>{
 const {fetchBatch,mergeFeed}=await import('../src/feed.js');const {createDemo,execute}=await import('../src/engine.js');const {upgradeState,createGroup}=await import('../src/leagues.js');
 t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).includes('/scores')?[]:[row()])));
 const usage={},config={provider:'propline',proplineKey:'test-only',proplineLeagues:[league],proplineBudget:900};const batch=await fetchBatch(config,usage);
 assert.equal(batch.events[0].provider,'propline');assert.equal(batch.events[0].providerEventId,'42');
 const s=upgradeState(createDemo());mergeFeed(s,batch);const group=createGroup(s,'u1',{name:'PropLine league',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});
 const event=batch.events[0];const bet=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'away',odds:event.outcomes.away}]});
 t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).includes('/scores')?[{...row(),status:'final',home_score:90,away_score:100}]:[])));
 usage.propline.scoreAt={};usage.propline.quoteAt={};const settled=await fetchBatch({...config,knownEvents:s.events.filter(e=>e.provider==='propline')},usage,[{...event,start:now-4*3600000}]);mergeFeed(s,settled);assert.equal(bet.payout,2300);assert.equal(bet.status,'won');assert.equal(s.events.find(e=>e.id===event.id).updated,0);
});
test('quota exhaustion preserves result requests and expired status never settles',async t=>{
 const usage={propline:{day:new Date().toISOString().slice(0,10),used:5,oddsUsed:5,cursor:0}},calls=[];
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response(JSON.stringify([{...row(),status:'expired'}]));});
 const b=await fetchPropLine({proplineKey:'test-only',proplineLeagues:[league],proplineBudget:8,pendingEvents:[{id:'propline:basketball_nba:42',providerEventId:'42',providerSport:league,start:now-4*3600000}]},usage);assert.equal(calls.length,1);assert(calls[0].includes('/scores'));assert.equal(b.oddsPaused,true);assert.equal(b.results.length,0);
 await assert.rejects(() => import('../src/feed.js').then(({fetchBatch})=>fetchBatch({provider:'propline',proplineKey:'test-only'}, {},[{id:'odds:pending',sport:'basketball'}])),/ODDS_API_KEY/);
});
test('successful legacy settlement survives a failing PropLine refresh',async t=>{
 const {fetchBatch}=await import('../src/feed.js');const calls=[];
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));if(String(url).includes('api.prop-line.com'))return new Response('{}',{status:401});return new Response(JSON.stringify([{id:'old',completed:true,home_team:'A',away_team:'B',scores:[{name:'A',score:'100'},{name:'B',score:'90'}]}]));});
 const b=await fetchBatch({provider:'propline',proplineKey:'test-only',key:'legacy-test',budget:450,leagues:[league],proplineLeagues:[league]}, {},[{id:'odds:old',sport:'basketball',providerSport:league,start:Date.now()-4*3600000}]);assert(calls[0].includes('the-odds-api'));assert.equal(b.results[0].event,'odds:old');assert.equal(b.results[0].winner,'home');assert(b.error);assert.equal(b.oddsPaused,true);
});
test('stable team keys resolve renamed teams and cancellation needs no orientation',()=>{
 const old={id:'propline:basketball_nba:42',providerEventId:'42',providerSport:league,home:'Old name',away:'Other name',providerHomeKey:'home',providerAwayKey:'away'};
 const score={...row(),home_team:'New name',away_team:'New other',home_team_id:null,away_team_id:null,home_team_key:'home',away_team_key:'away',status:'final',home_score:100,away_score:90};
 assert.equal(normalizePropLine([],[score],league,[old]).results[0].winner,'home');
 assert.equal(normalizePropLine([],[{id:'42',status:'cancelled'}],league,[old]).results[0].winner,'void');
 const merged=row();merged.id='new';merged.merged_from_event_ids=['42'];merged.home_team_key='home';merged.away_team_key='away';assert.equal(normalizePropLine([merged],[{...score,id:'new'}],league,[old]).results[0].event,old.id);
});
test('legacy outage does not prevent primary quotes or primary settlements',async t=>{
 const {fetchBatch}=await import('../src/feed.js');let primaryCalls=0;
 t.mock.method(globalThis,'fetch',async url=>{if(String(url).includes('the-odds-api'))return new Response('{}',{status:503});primaryCalls++;return new Response(JSON.stringify(String(url).includes('/scores')?[{...row(),status:'final',home_score:100,away_score:90}]:[row()]));});
 const batch=await fetchBatch({provider:'propline',proplineKey:'test-only',key:'old-test',budget:450,leagues:[league],proplineLeagues:[league]}, {},[{id:'odds:old',sport:'basketball',providerSport:league,start:Date.now()-4*3600000}]);assert.equal(primaryCalls,2);assert.equal(batch.events.length,1);assert.equal(batch.results[0].winner,'home');assert(batch.error);
});
test('one-sided spreads use explicit side and ambiguous single legs are excluded',()=>{
 const r=row();r.bookmakers[0].markets.push({key:'spreads',last_update:new Date(now).toISOString(),outcomes:[{name:'Book away',side:'away',point:4.5,price:-110}]});
 const event=normalizePropLine([r],[],league).events[0];assert.deepEqual(event.marketInfo['spread:away:4.5'],{kind:'spread',side:'away',point:4.5});assert(!event.outcomes['spread:home:4.5']);
 delete r.bookmakers[0].markets.at(-1).outcomes[0].side;assert.equal(Object.keys(normalizePropLine([r],[],league).events[0].marketInfo).length,0);
});
test('confirmed participant conflicts never fall back to matching display names',()=>{
 const r=row(),old={id:'accepted',providerEventId:'42',providerSport:league,home:'Home',away:'Away',providerHomeId:'other-h',providerAwayId:'other-a'};
 assert.equal(normalizePropLine([r],[{...r,status:'final',home_score:100,away_score:90}],league,[old]).events.length,0);
 assert.equal(normalizePropLine([],[{...r,status:'final',home_score:100,away_score:90}],league,[old]).results.length,0);
 const partial={...old,providerAwayId:null};assert.equal(normalizePropLine([],[{...r,status:'final',home_score:100,away_score:90}],league,[partial]).results.length,0);
});
test('successful primary scores survive an odds outage',async t=>{
 t.mock.method(globalThis,'fetch',async url=>new Response(String(url).includes('/scores')?JSON.stringify([{...row(),status:'final',home_score:100,away_score:90}]):'{}',{status:String(url).includes('/scores')?200:503}));
 const batch=await fetchPropLine({proplineKey:'fake',proplineLeagues:[league]},{});assert.equal(batch.results[0].winner,'home');assert(batch.error);assert(batch.oddsPaused);
});
test('successful league results survive a different league outage',async t=>{
 t.mock.method(globalThis,'fetch',async url=>new Response(String(url).includes(league)?JSON.stringify(String(url).includes('/scores')?[{...row(),status:'final',home_score:100,away_score:90}]:[]):'{}',{status:String(url).includes(league)?200:500}));
 const batch=await fetchPropLine({proplineKey:'fake',proplineLeagues:[league,'soccer_epl']},{});assert.equal(batch.results[0].winner,'home');assert(batch.error);
});
test('pending removed leagues receive the last result request before unused configured leagues',async t=>{
 const pending={id:'propline:basketball_nba:42',providerEventId:'42',providerSport:league,home:'Home',away:'Away',start:now-3600000};
 t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).includes(league)?[{...row(),status:'final',home_score:100,away_score:90}]:[])));
 const usage={propline:{day:new Date().toISOString().slice(0,10),used:7,oddsUsed:4,cursor:0}};
 const batch=await fetchPropLine({proplineKey:'fake',proplineLeagues:['soccer_epl'],proplineBudget:8,pendingEvents:[pending],knownEvents:[pending]},usage);assert.equal(batch.results[0].event,pending.id);assert.equal(usage.propline.used,8);
});
test('final ID merges use the documented free ID crosswalk rather than a name join',async t=>{
 const pending={id:'propline:basketball_nba:old',providerEventId:'old',providerSport:league,providerHomeId:'h',providerAwayId:'a',home:'Home',away:'Away',start:now-3600000};
 t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).endsWith('/ids')?[{...row(),merged_from_event_ids:['old']}]:String(url).includes('/scores')?[{...row(),status:'final',home_score:100,away_score:90}]:[])));
 const batch=await fetchPropLine({proplineKey:'fake',proplineLeagues:[league],pendingEvents:[pending],knownEvents:[pending]},{});assert.equal(batch.results.find(r=>r.event===pending.id)?.winner,'home');
});
test('verified leagues without pending events do not repeatedly consume score allowance',async t=>{
 const calls=[];t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response('[]');});const usage={},config={proplineKey:'fake',proplineLeagues:[league]};
 await fetchPropLine(config,usage);await fetchPropLine(config,usage);assert.equal(calls.filter(url=>url.includes('/scores')).length,1);
});
test('malformed quote does not discard independently valid final scores',async t=>{
 const {fetchBatch}=await import('../src/feed.js');t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).includes('/scores')?[{...row(),status:'final',home_score:100,away_score:90}]:[{...row(),home_team:''}])));
 const batch=await fetchBatch({provider:'propline',proplineKey:'fake',proplineLeagues:[league]},{});assert.equal(batch.results[0]?.winner,'home');assert(batch.error);assert.equal(batch.events.length,0);
});
test('final alias recovery receives quota before discovery in unused leagues',async t=>{
 const pending={id:'propline:basketball_nba:old',providerEventId:'old',providerSport:league,providerHomeId:'h',providerAwayId:'a',home:'Home',away:'Away',start:now-3600000};
 t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).endsWith('/ids')?[{...row(),merged_from_event_ids:['old']}]:String(url).includes(league)?[{...row(),status:'final',home_score:100,away_score:90}]:[])));
 const usage={propline:{day:new Date().toISOString().slice(0,10),used:6,oddsUsed:0,cursor:0}};
 const batch=await fetchPropLine({proplineKey:'fake',proplineLeagues:['soccer_epl'],proplineBudget:8,pendingEvents:[pending],knownEvents:[pending]},usage);assert.equal(batch.results.find(r=>r.event===pending.id)?.winner,'home');
});
test('recent settled accepted events still receive periodic correction checks',async t=>{
 const event={id:'propline:basketball_nba:42',providerEventId:'42',providerSport:league,home:'Home',away:'Away',start:now-3*3600000,result:'home',settlementDeadline:now+3600000};
 const usage={propline:{day:new Date().toISOString().slice(0,10),used:2,oddsUsed:1,cursor:0,verified:[league],scoreAt:{[league]:now-2*3600000}}};
 t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).includes('/scores')?[{...row(),status:'final',home_score:90,away_score:100}]:[])));
 const batch=await fetchPropLine({proplineKey:'fake',proplineLeagues:[league],knownEvents:[event]},usage);assert.equal(batch.results.find(r=>r.event===event.id)?.winner,'away');
});

test('publishing primary prices before enrichment and then the final batch settles an accepted ticket once',async t=>{
 const {fetchBatch,mergeFeed}=await import('../src/feed.js'),{createDemo,execute}=await import('../src/engine.js'),{upgradeState,createGroup}=await import('../src/leagues.js');
 const s=upgradeState(createDemo());s.events=[];mergeFeed(s,normalizePropLine([row()],[],league));const group=createGroup(s,'u1',{name:'Early publication',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0}),event=s.events[0];
 const bet=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'away',odds:2.3}]});event.start=Date.now()-3600000;let publications=0;
 t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).includes('/scores')?[{...row(),status:'final',home_score:90,away_score:100}]:[{...row(),id:'next'}])));
 const usage={},batch=await fetchBatch({provider:'propline',proplineKey:'test-only',proplineLeagues:[league],knownEvents:[event],onPrimary:async primary=>{publications++;mergeFeed(s,primary);assert.equal(bet.status,'won');assert.equal(s.wallets[group.id].u1.cash,101300);}},usage,[event]);
 mergeFeed(s,batch);assert.equal(publications,1);assert.equal(bet.payout,2300);assert.equal(s.wallets[group.id].u1.cash,101300);
});

test('early publication validates duplicate event IDs before invoking the state writer',async t=>{
 const {fetchBatch}=await import('../src/feed.js');let publications=0;
 t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).includes('/scores')?[]:[row(),row()])));
 await assert.rejects(()=>fetchBatch({provider:'propline',proplineKey:'test-only',proplineLeagues:[league],onPrimary:async()=>{publications++;}},{}),/Identificador/);assert.equal(publications,0);
});
