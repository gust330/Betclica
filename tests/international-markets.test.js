import test from 'node:test';
import assert from 'node:assert/strict';
import {EUROPEAN_COMPETITIONS,SEASONAL_COMPETITIONS,CUP_SOURCES,configuredCompetitions,competitionName} from '../public/competitions.js';
import {fetchPropLine,seasonalAvailability,normalizePropLine} from '../src/propline.js';
import {readRegulationScore} from '../src/regulation.js';
const world='soccer_fifa_world_cup',euro='soccer_uefa_european_championship',day=new Date().toISOString().slice(0,10),midnight=Date.parse(day+'T00:00:00Z');
const settings={proplineKey:'test-only',proplineBook:'bovada',proplineLeagues:[world,euro]};
const catalogue=active=>[{key:'soccer_world_finals',title:'FIFA World Cup 2026',active},{key:euro,title:'UEFA Euro',active}];
function odds(){return {id:'42',espn_event_id:'100',home_team_id:'espn.soccer:1',away_team_id:'espn.soccer:2',home_team:'Home',away_team:'Away',commence_time:new Date(Date.now()+3600000).toISOString(),bookmakers:[{key:'bovada',markets:[{key:'h2h',last_update:new Date(Date.now()).toISOString(),outcomes:[{name:'Home',price:100},{name:'Away',price:200},{name:'Draw',price:250}]}]}]};}
function summary(){return {header:{id:'100',competitions:[{id:'100',status:{type:{name:'STATUS_FINAL_AET',completed:true},period:4},competitors:[{id:'1',homeAway:'home',score:'3'},{id:'2',homeAway:'away',score:'2'}]}]},keyEvents:[['h1','1',1],['h2','1',2],['a1','2',1],['a2','2',2],['h3','1',3]].map(([id,team,period])=>({id,scoringPlay:true,team:{id:team},period:{number:period}}))};}

test('the Europe profile replaces the two optional leagues with finals tournaments and keeps NBA',()=>{
 assert.equal(EUROPEAN_COMPETITIONS.length,11);assert(!EUROPEAN_COMPETITIONS.some(k=>/eredivisie|conference/.test(k)));assert(EUROPEAN_COMPETITIONS.includes(world));assert(EUROPEAN_COMPETITIONS.includes(euro));assert(EUROPEAN_COMPETITIONS.includes('basketball_nba'));
 assert.equal(CUP_SOURCES[world],'fifa.world');assert.equal(CUP_SOURCES[euro],'uefa.euro');assert.equal(competitionName(euro),'UEFA Euro');assert.equal(competitionName(world),'FIFA World Cup');assert.deepEqual(configuredCompetitions('europe'),EUROPEAN_COMPETITIONS);assert.notEqual(configuredCompetitions('europe'),EUROPEAN_COMPETITIONS);
 assert.equal(competitionName('soccer_netherlands_eredivisie'),'Eredivisie','Stored/accepted identities remain readable');assert.deepEqual(configuredCompetitions('soccer_epl, basketball_nba'),['soccer_epl','basketball_nba']);
});

test('seasonal catalogue binding requires unique finals identity and never accepts qualifiers or futures',()=>{
 const active=seasonalAvailability(catalogue(true),SEASONAL_COMPETITIONS);assert.equal(active[world].status,'active');assert.equal(active[world].key,'soccer_world_finals');assert.equal(active[euro].status,'active');
 assert.equal(seasonalAvailability(catalogue(false),[world])[world].status,'inactive');assert.equal(seasonalAvailability([],[world])[world].status,'unconfirmed');
 for(const rows of [[...catalogue(true),{key:world,title:'FIFA World Cup',active:true}],[{key:'soccer_fifa_world_cup_qualifiers_europe',title:'FIFA World Cup',active:true}],[{key:'soccer_world_winner',title:'FIFA World Cup',active:true}],[{key:world,title:'FIFA World Cup',active:true,has_outrights:true}]])assert.equal(seasonalAvailability(rows,[world])[world].status,'unconfirmed');
 for(const bad of [null,{},[{}],[{key:world,active:'yes'}]])assert.throws(()=>seasonalAvailability(bad,[world]));
});

test('inactive tournaments share four catalogue reads per day and never poll their odds or scores',async t=>{
 let clock=midnight;const usage={},calls=[];t.mock.method(Date,'now',()=>clock);
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response(JSON.stringify(catalogue(false)));});
 for(let i=0;i<120;i++){clock=midnight+i*720000;const batch=await fetchPropLine(settings,usage);assert.equal(batch.events.length,0);assert(batch.marketCoverage.seasonal.every(v=>v.status==='inactive'));}
 assert.equal(calls.length,4);assert(calls.every(url=>url==='https://api.prop-line.com/v1/sports'));assert.equal(usage.propline.used,4);assert.equal(usage.propline.oddsUsed,4);
 usage.propline.day='2000-01-01';await fetchPropLine(settings,usage);assert.equal(calls.length,4,'A still-valid six-hour catalogue survives UTC quota reset');
});

test('a tournament becomes available after catalogue refresh using the provider-confirmed sport key',async t=>{
 let clock=midnight,active=false;const usage={},calls=[];t.mock.method(Date,'now',()=>clock);
 t.mock.method(globalThis,'fetch',async url=>{url=String(url);calls.push(url);return new Response(JSON.stringify(url==='https://api.prop-line.com/v1/sports'?catalogue(active):url.includes('/scores')?[]:[odds()]));});
 const old={id:'old-quote',providerSport:world,providerEventId:'old',start:clock+86400000};const initial=await fetchPropLine({...settings,knownEvents:[old]},usage);assert(initial.invalidated.includes(old.id));
 clock+=21600001;active=true;const batch=await fetchPropLine({...settings,proplineFocus:world},usage);assert.equal(batch.quoteRefresh.status,'updated');assert.equal(batch.events[0].providerSport,world);assert(calls.some(url=>url.includes('/soccer_world_finals/odds')));assert(!calls.some(url=>url.includes('/'+euro+'/odds')));
});

test('accepted knockout results still use their reserve when the tournament is inactive',async t=>{
 const old={id:'propline:'+world+':42',providerEventId:'42',providerSport:world,providerEspnEventId:'100',providerHomeId:'espn.soccer:1',providerAwayId:'espn.soccer:2',home:'Home',away:'Away',start:Date.now()-3600000},usage={propline:{day,used:540,oddsUsed:540,seasonal:{at:Date.now(),entries:{[world]:{status:'inactive',key:'soccer_world_finals'},[euro]:{status:'inactive',key:euro}}}}},calls=[];
 t.mock.method(globalThis,'fetch',async url=>{url=String(url);calls.push(url);return new Response(JSON.stringify(url.includes('site.api.espn.com')?summary():[{...odds(),status:'final',home_score:3,away_score:2}]));});
 const batch=await fetchPropLine({...settings,knownEvents:[old],pendingEvents:[old]},usage);assert.equal(batch.results[0].winner,'draw');assert.equal(batch.results[0].home,2);assert.equal(batch.results[0].away,2);assert(calls[0].includes('/soccer_world_finals/scores'));assert(calls[1].includes('/fifa.world/summary'));assert.equal(calls.length,2);assert.equal(usage.propline.oddsUsed,540);
 for(const league of [euro,world])assert.deepEqual(await readRegulationScore({...odds(),espn_event_id:'100'},league,{},{}),{home:2,away:2});
});

test('focused reads share a fixed window allowance with background refresh and cannot refill it',async t=>{
 let clock=midnight;const selected=EUROPEAN_COMPETITIONS.slice(0,6),usage={propline:{day,used:0,oddsUsed:0,verified:selected}},calls=[];t.mock.method(Date,'now',()=>clock);
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response('[]');});
 for(const league of selected.slice(0,5))assert.equal((await fetchPropLine({...settings,proplineLeagues:selected,proplineFocus:league},usage)).quoteRefresh.status,'updated');
 assert.equal((await fetchPropLine({...settings,proplineLeagues:selected,proplineFocus:selected[5]},usage)).quoteRefresh.status,'budget');assert.equal(calls.length,5);
 const next=await fetchPropLine({...settings,proplineLeagues:selected},usage);assert(next.oddsPaused);assert.equal(calls.length,5);
 clock+=720000;assert.equal((await fetchPropLine({...settings,proplineLeagues:selected,proplineFocus:selected[5]},usage)).quoteRefresh.status,'updated');assert.equal(calls.length,6);assert.equal(usage.propline.cursor,undefined,'Focused reads preserve background rotation');
});

test('an outright winner listing cannot become a match quote or result even when it resembles a fixture',()=>{
 const row={...odds(),is_outright:true};assert.equal(normalizePropLine([row],[],world,[],'bovada').events.length,0);
 assert.equal(normalizePropLine([],[{...row,status:'cancelled'}],world,[],'bovada').results.length,0);
});

test('background polling leaves capacity for a viewed competition in the same window',async t=>{
 const selected=EUROPEAN_COMPETITIONS.slice(0,6),usage={propline:{day,used:0,oddsUsed:0,verified:selected}},calls=[];t.mock.method(Date,'now',()=>midnight);
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response('[]');});
 await fetchPropLine({...settings,proplineLeagues:selected},usage);assert.equal(calls.length,3);assert.equal(usage.propline.discoveryWindow.limit,5);
 const batch=await fetchPropLine({...settings,proplineLeagues:selected,proplineFocus:selected[4]},usage);assert.equal(batch.quoteRefresh.status,'updated');assert.equal(calls.length,4);
});

test('a malformed seasonal catalogue retries after backoff rather than caching failure for six hours',async t=>{
 let clock=midnight,valid=false;const usage={},calls=[];t.mock.method(Date,'now',()=>clock);
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response(JSON.stringify(valid?catalogue(false):{}));});
 await assert.rejects(()=>fetchPropLine(settings,usage));assert(usage.propline.seasonal.failed);clock+=900001;valid=true;
 const batch=await fetchPropLine(settings,usage);assert(batch.marketCoverage.seasonal.every(v=>v.status==='inactive'));assert.equal(calls.length,2);
});

test('UTC quota reset preserves a recently attempted league cooldown',async t=>{
 const league='soccer_epl',usage={propline:{day:'2000-01-01',used:900,oddsUsed:540,quoteAt:{[league]:Date.now()-60000}}};let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('[]');});
 const batch=await fetchPropLine({...settings,proplineLeagues:[league],proplineFocus:league},usage);assert.equal(batch.quoteRefresh.status,'cooldown');assert.equal(calls,0);assert.equal(usage.propline.used,0);
});

test('retry feedback honours account exhaustion and provider backoff beyond a league cooldown',async t=>{
 const league='soccer_epl';let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('[]');});
 for(const quota of [{used:900,oddsUsed:540},{used:1,oddsUsed:1,retryAt:Date.now()+3600000}]){
  const usage={propline:{day,quoteAt:{[league]:Date.now()-60000},...quota}},batch=await fetchPropLine({...settings,proplineLeagues:[league],proplineFocus:league},usage);
  assert.equal(batch.quoteRefresh.status,'cooldown');assert(batch.quoteRefresh.retryAt>=(quota.retryAt||midnight+86400000));
 }
 assert.equal(calls,0);
});
