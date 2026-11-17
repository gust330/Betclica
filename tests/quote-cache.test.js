import test from 'node:test';
import assert from 'node:assert/strict';
import {canSelectQuote,quoteNeedsRefresh,quoteUpdatedAt} from '../public/markets.js';
import {marketContent} from '../public/market-board.js';
import {createDemo,execute} from '../src/engine.js';
import {upgradeState,createGroup} from '../src/leagues.js';

function fixture(){
 const s=upgradeState(createDemo()),event={...s.events[0],id:'saved-quote',demo:false,provider:'propline',updated:Date.now()-3600000,marketInfo:{},quoteUpdated:{},outcomes:{home:2.5,draw:3,away:4}};
 s.events.push(event);const group=createGroup(s,'u1',{name:'Saved quotes',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});return {s,event,group};
}
test('expired saved prices remain selectable without changing their source timestamp or accepting stale money entries',()=>{
 const {s,event,group}=fixture(),timestamp=quoteUpdatedAt(event),before=s.wallets[group.id].u1.cash;
 assert(canSelectQuote(event));assert(quoteNeedsRefresh(event));
 const html=marketContent(event,[]);assert(!html.includes('disabled'));assert(html.includes('confirmação automática antes de apostar'));
 assert.throws(()=>execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'home',odds:2.5}]}),/desatualizadas/);
 assert.equal(s.wallets[group.id].u1.cash,before);assert.equal(quoteUpdatedAt(event),timestamp);
 event.quoteUpdated.home=Date.now();assert(!quoteNeedsRefresh(event));
 const bet=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'home',odds:2.5}]});assert.equal(bet.legs[0].odds,2.5);assert.equal(s.wallets[group.id].u1.cash,before-1000);
});
test('withdrawn, started, resolved and retired fixtures never become selectable as cached prices',()=>{
 for(const change of [{updated:0},{start:Date.now()-1},{result:'void'},{sport:'tennis'},{settlementDeadline:Date.now()-1}]){
  const {event}=fixture();Object.assign(event,change);assert(!canSelectQuote(event));assert(marketContent(event,[]).includes('disabled'));
 }
 const {event}=fixture();assert(!canSelectQuote(event,'missing'));assert(canSelectQuote(event,'away'));
});
test('freshness and cache eligibility are checked per outcome',()=>{
 const {event}=fixture();event.quoteUpdated={home:Date.now(),away:0};assert(canSelectQuote(event,'home'));assert(!quoteNeedsRefresh(event,'home'));assert(!canSelectQuote(event,'away'));assert(quoteNeedsRefresh(event,'away'));assert(canSelectQuote(event,'draw'));assert(quoteNeedsRefresh(event,'draw'));
});
