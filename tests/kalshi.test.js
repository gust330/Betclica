import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeKalshiEvent,normalizeKalshiResult} from '../src/kalshi.js';
import {nativeFixture,players as ids,ticker} from './helpers/kalshi.js';
const now=Date.now();
const fixture=()=>nativeFixture(now);
const parse=(f,observed=now)=>normalizeKalshiEvent(f.event,f.milestone,f.live,observed,now);
test('native ATP/WTA quotes bind exact event/milestone/player/YES contract IDs and visible decimal odds',()=>{
 const f=fixture(),event=parse(f);assert.equal(event.id,'kalshi:'+ticker);assert.equal(event.sport,'tennis');assert.equal(event.start,now+3600000);assert.equal(event.home,'Player One');assert.equal(event.outcomes.home,1.61);assert.equal(event.outcomes.away,2.63);assert.equal(event.contracts.home.ticker,ticker+'-0');assert.equal(event.providerHomeId,ids[0]);assert.equal(event.updated,now);
 f.event.markets.reverse();assert.equal(parse(f).home,'Player One','Response order cannot swap participants');
  [f.milestone.details.first_competitor_id,f.milestone.details.second_competitor_id]=[ids[1],ids[0]];assert.equal(parse(f).home,'Player One','Provider ordering changes cannot swap accepted home/away identity');
 f.event.series_ticker='KXWTAMATCH';f.milestone.details.tour='WTA';assert.equal(parse(f),null,'Series and exact native event ticker must agree');
});
test('native WTA singles use the same exact-ID quote contract',()=>{
 const f=fixture(),wta=ticker.replace('KXATP','KXWTA');f.event.event_ticker=wta;f.event.series_ticker='KXWTAMATCH';f.milestone.details.tour='WTA';f.milestone.details.main_game_event_ticker=wta;for(const m of f.event.markets){m.event_ticker=wta;m.ticker=m.ticker.replace(ticker,wta);}assert.equal(parse(f).league.split(' · ')[0],'WTA');
});
test('started/stale/mismatched/illiquid/unknown native fixtures cannot become selectable',()=>{
 for(const mutate of [f=>f.live.details.status='in_progress',f=>f.milestone.details.first_competitor_id='not-a-uuid',f=>f.live.details.competitor2_id=ids[0],f=>f.live.details.competitor1_id='other',f=>f.milestone.details.main_game_event_ticker='other',f=>f.milestone.start_date=new Date(now+30000).toISOString(),f=>f.event.markets[0].yes_ask_size_fp='0.00',f=>f.event.markets[0].yes_ask_dollars='0',f=>f.event.markets[0].status='closed',f=>f.event.markets[0].custom_strike.tennis_competitor='other',f=>f.event.markets[0].rules_primary='',f=>f.milestone.type='tennis_tournament_doubles']){const f=fixture();mutate(f);assert.equal(parse(f),null);}
 assert.equal(parse(fixture(),now-31000),null);assert.equal(parse(fixture(),now+60001),null);
});
test('settlement follows both immutable finalized contracts, never score guesses or provisional winners',()=>{
 const f=fixture(),event=parse(f),markets=f.event.markets.map((m,i)=>({...m,status:'finalized',result:i?'no':'yes',settlement_value_dollars:i?'0.0000':'1.0000'}));
 assert.deepEqual(normalizeKalshiResult(event,markets),{event:event.id,winner:'home'});
 markets[0].status='determined';assert.equal(normalizeKalshiResult(event,markets),null);markets[0].status='finalized';markets[0].rules_primary='Different rule';assert.equal(normalizeKalshiResult(event,markets),null);
});
test('virtual fair-price cancellation refunds while contradictory binary payouts stay unresolved',()=>{
 const f=fixture(),event=parse(f),markets=f.event.markets.map((m,i)=>({...m,status:'finalized',result:'scalar',settlement_value_dollars:i?'0.6000':'0.4000'}));
 assert.deepEqual(normalizeKalshiResult(event,markets),{event:event.id,winner:'void'});markets[1].settlement_value_dollars='0.5000';assert.equal(normalizeKalshiResult(event,markets),null);
 for(const m of markets){m.result='yes';m.settlement_value_dollars='1.0000';}assert.equal(normalizeKalshiResult(event,markets),null);
});
test('both settled sides are required: away, neither winner, missing, duplicates and unknown values',()=>{
 const f=fixture(),event=parse(f),markets=f.event.markets.map((m,i)=>({...m,status:'finalized',result:i?'yes':'no',settlement_value_dollars:i?'1.0000':'0.0000'}));
 assert.equal(normalizeKalshiResult(event,markets).winner,'away');assert.equal(normalizeKalshiResult(event,[markets[0]]),null);assert.equal(normalizeKalshiResult(event,[...markets,markets[0]]),null);
 markets[1].result='no';markets[1].settlement_value_dollars='0.0000';assert.equal(normalizeKalshiResult(event,markets).winner,'void');markets[1].settlement_value_dollars='NaN';assert.equal(normalizeKalshiResult(event,markets),null);
});
