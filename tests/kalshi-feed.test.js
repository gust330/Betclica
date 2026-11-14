import test from 'node:test';import assert from 'node:assert/strict';
import {fetchKalshi,preflightKalshi,sameTennisContract} from '../src/kalshi-feed.js';
import {normalizeKalshiEvent} from '../src/kalshi.js';import {fetchBatch,mergeFeed} from '../src/feed.js';
import {nativeFixture,nativeFetch} from './helpers/kalshi.js';import {initialState} from '../src/application.js';
const config={kalshi:true,kalshiBudget:100,deadline:Date.now()+40000};
const parse=f=>normalizeKalshiEvent(f.event,f.milestone,f.live,Date.now());
test('bounded native discovery rotates tours/cursors and reserves separate quote usage before HTTP',async()=>{
 const f=nativeFixture(),usage={},original=global.fetch;let saves=0;
 const mock=nativeFetch(f,(url,calls)=>{assert.ok(saves>=calls.length);});global.fetch=mock.fetch;
 try{
  const first=await fetchKalshi({...config,reserve:async()=>{saves++;}},usage);
  assert.equal(first.events.length,1);assert.deepEqual(first.coverage,['tennis']);assert.equal(usage.kalshi.used,4);assert.equal(usage.kalshi.quoteUsed,4);
  await fetchKalshi({...config,reserve:async()=>{saves++;}},usage);
  assert.ok(mock.calls[0].includes('series_ticker=KXATPMATCH'));assert.ok(mock.calls[3].includes('series_ticker=KXWTAMATCH'));assert.ok(mock.calls[4].includes('series_ticker=KXWTAMATCH'));assert.equal(usage.kalshi.used,8,'Both tours are queried each refresh; wrong-tour rows receive no further reads');
 }finally{global.fetch=original;}
});
test('entry preflight reads single contracts and exact live identity; short shared observations avoid duplicate reads',async()=>{
 const f=nativeFixture(),event=parse(f),original=global.fetch,mock=nativeFetch(f);global.fetch=mock.fetch;
 try{
  const batch=await preflightKalshi(config,{},[event]);assert.equal(batch.events.length,1);assert.ok(batch.events[0].preflightAt);assert.equal(mock.calls.length,4);assert.equal(sameTennisContract(event,batch.events[0]),true);
  await preflightKalshi(config,{},batch.events);assert.equal(mock.calls.length,4);
  f.live.details.status='in_progress';const rejected=await preflightKalshi(config,{},[event]);assert.deepEqual(rejected.invalidated,[event.id]);assert.equal(rejected.events.length,0);
 }finally{global.fetch=original;}
});
test('immutable participant, milestone and rule changes invalidate new entries and never overwrite accepted settlement bindings',async()=>{
 for(const mutate of [f=>f.milestone.id='44444444-4444-4444-8444-444444444444',f=>f.event.markets[0].rules_primary+=' changed',f=>f.live.details.competitor2_id=f.live.details.competitor1_id]){
  const f=nativeFixture(),event=parse(f),original=global.fetch;mutate(f);global.fetch=nativeFetch(f).fetch;
  try{const batch=await preflightKalshi(config,{},[event]);assert.deepEqual(batch.invalidated,[event.id]);}finally{global.fetch=original;}
 }
 const f=nativeFixture(),event=parse(f),s=initialState(false);s.events=[event];const changed=structuredClone(event);changed.contracts.home.ticker+='OTHER';changed.outcomes.home=99;mergeFeed(s,{events:[changed],results:[],coverage:['tennis']});assert.equal(s.events[0].contracts.home.ticker,event.contracts.home.ticker);assert.equal(s.events[0].outcomes.home,1.61);assert.equal(s.events[0].updated,0);
});
test('pending settlement survives vanished quotes and uses historical 404 fallback on each frozen contract',async()=>{
 const f=nativeFixture(),event=parse(f),original=global.fetch;event.start=Date.now()-3600000;
 for(const [i,m]of f.event.markets.entries())Object.assign(m,{status:'finalized',result:i?'no':'yes',settlement_value_dollars:i?'0.0000':'1.0000'});
 const mock=nativeFetch(f,url=>url.pathname.includes('/v2/markets/')?new Response('',{status:404}):null);global.fetch=mock.fetch;
 try{const batch=await fetchKalshi({...config,kalshi:false}, {},[event]);assert.deepEqual(batch.results,[{event:event.id,winner:'home'}]);assert.equal(mock.calls.length,4);assert.equal(mock.calls.filter(p=>p.includes('/historical/markets/')).length,2);}finally{global.fetch=original;}
});
test('result reserve survives exhausted quote budget; 429 backoff and deadlines prevent further HTTP calls',async()=>{
 const f=nativeFixture(),event=parse(f),original=global.fetch;event.start=Date.now()-1000;const day=new Date().toISOString().slice(0,10);
 let mock=nativeFetch(f);global.fetch=mock.fetch;
 try{
  const usage={kalshi:{day,used:60,quoteUsed:60,tour:0,cursors:{}}};await fetchKalshi(config,usage,[event]);assert.equal(mock.calls.length,2);assert.equal(usage.kalshi.used,62);
  mock=nativeFetch(f,()=>new Response('',{status:429,headers:{'Retry-After':'60'}}));global.fetch=mock.fetch;const failed={};await preflightKalshi(config,failed,[event]);assert.equal(mock.calls.length,1);assert.ok(failed.kalshi.retryAt>Date.now()+59000);await preflightKalshi(config,failed,[event]);assert.equal(mock.calls.length,1);
  await fetchKalshi({...config,deadline:Date.now()+1000},{},[event]);assert.equal(mock.calls.length,1);
 }finally{global.fetch=original;}
});
test('native results are preserved when football quotes fail, and primary results survive a native outage',async()=>{
 const f=nativeFixture(),event=parse(f),original=global.fetch;event.start=Date.now()-1000;
 for(const [i,m]of f.event.markets.entries())Object.assign(m,{status:'finalized',result:i?'no':'yes',settlement_value_dollars:i?'0.0000':'1.0000'});
 global.fetch=nativeFetch(f).fetch;
 try{const batch=await fetchBatch({...config,provider:'propline',proplineKey:'synthetic',proplineLeagues:['basketball_nba']},{},[event]);assert.equal(batch.results[0].winner,'home');assert.match(batch.error,/futebol/);
 global.fetch=async url=>String(url).startsWith('https://fixture.invalid')?Response.json({events:[],results:[{event:'football:1',winner:'home',home:1,away:0}],coverage:['football']}):new Response('',{status:503});
 const batch2=await fetchBatch({...config,url:'https://fixture.invalid/feed'},{},[event]);assert.equal(batch2.results[0].event,'football:1');assert.match(batch2.error,/ténis/);
 }finally{global.fetch=original;}
});
test('expired observations, cached HTTP quotes and relisted contracts stay unavailable',async()=>{
 const f=nativeFixture(),event=parse(f),original=global.fetch;
 global.fetch=nativeFetch(f,()=>Response.json({market:f.event.markets[0]},{headers:{Age:'31'}})).fetch;
 try{assert.deepEqual((await preflightKalshi(config,{},[event])).invalidated,[event.id]);}finally{global.fetch=original;}
});
test('both tours refresh within the twelve-minute cycle and remain fresh past the previous fifteen-minute outage',async()=>{
 const originalFetch=global.fetch,originalNow=Date.now,base=Date.now();let clock=base;Date.now=()=>clock;
 const atp=nativeFixture(base+86400000),wta=structuredClone(atp),oldTicker=wta.event.event_ticker,newTicker=oldTicker.replace('KXATP','KXWTA');wta.event.event_ticker=newTicker;wta.event.series_ticker='KXWTAMATCH';wta.milestone.details.tour='WTA';wta.milestone.details.main_game_event_ticker=newTicker;
 for(const m of wta.event.markets){m.event_ticker=newTicker;m.ticker=m.ticker.replace(oldTicker,newTicker);}
 const mocks={KXATPMATCH:nativeFetch(atp),KXWTAMATCH:nativeFetch(wta)};let tour;
 global.fetch=async input=>{const url=new URL(input);tour=url.searchParams.get('series_ticker')||(url.searchParams.get('related_event_ticker')?.startsWith('KXWTA')?'KXWTAMATCH':url.pathname.includes('/live_data/')?tour:'KXATPMATCH');return mocks[tour].fetch(input);};
 try{
  const usage={},s=initialState(false),first=await fetchKalshi({kalshi:true,kalshiBudget:100,deadline:clock+15000},usage);assert.equal(first.events.length,2);mergeFeed(s,first);
  clock+=720000;const second=await fetchKalshi({kalshi:true,kalshiBudget:100,deadline:clock+15000,knownEvents:s.events},usage);assert.equal(second.events.length,2);mergeFeed(s,second);
  clock=base+900001;assert(s.events.every(e=>clock-e.updated<900000),'Neither tour expires before the next twelve-minute refresh');assert.equal(usage.kalshi.used,12);
 }finally{Date.now=originalNow;global.fetch=originalFetch;}
});
