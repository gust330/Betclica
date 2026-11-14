import test from 'node:test';import assert from 'node:assert/strict';
import {createDemo,execute,snapshot,messagePage,ledgerPage,seasonHistory} from '../src/engine.js';
import {upgradeState,startNextSeason} from '../src/leagues.js';
const build=()=>upgradeState(createDemo());
test('pool picks stay private until entry closes; own picks remain visible',()=>{
 const s=build(),p=execute(s,'u1',{type:'pool',group:'g1',title:'Independent picks',format:'matchday',events:['e1'],entry:1000});execute(s,'u1',{type:'enter',group:'g1',id:p.id,picks:[{event:'e1',outcome:'home'}]});
 assert.equal(snapshot(s,'u2','g1').pools[0].entries[0].picksHidden,true);assert.deepEqual(snapshot(s,'u2','g1').pools[0].entries[0].picks,[]);assert.equal(snapshot(s,'u1','g1').pools[0].entries[0].picks[0].outcome,'home');
 s.events.find(e=>e.id==='e1').start=Date.now()-1;assert.equal(snapshot(s,'u2','g1').pools[0].entries[0].picks[0].outcome,'home');assert.equal(p.entries[0].picks[0].outcome,'home');
});
test('chat pages are bounded and preserve older reply/receipt context without leaking groups',()=>{
 const s=build();s.messages=[];const bet=execute(s,'u1',{type:'bet',group:'g1',stake:1000,legs:[{event:'e1',outcome:'home'}]});
 const first=execute(s,'u1',{type:'message',group:'g1',text:'original',receipt:bet.id});for(let i=0;i<120;i++)execute(s,'u2',{type:'message',group:'g1',text:'message '+i,reply:i===119?first.id:undefined});
 const value=snapshot(s,'u1','g1');assert.equal(value.messages.length,50);assert.equal(value.messagePage.hasMore,true);assert.equal(value.replyContext[0].id,first.id);assert.equal(value.receipts[0].id,bet.id);
 const older=messagePage(s,'u1','g1',value.messagePage.before);assert.equal(older.messages.length,50);assert(!older.messages.some(m=>value.messages.some(v=>v.id===m.id)));assert(older.messages.at(-1).at<=value.messages[0].at);
 assert.throws(()=>messagePage(s,'u2','g2'));assert.throws(()=>messagePage(s,'u1','g1','not-in-group'));assert.equal(s.messages.length,121);
});
test('archive metadata stays small while explicit season history retains every entry',()=>{
 const s=build();s.groups[0].end=Date.now()-1;startNextSeason(s,'u1','g1',{name:'Next season',days:30,bankroll:100000,rescueAmount:0,rescueCount:0,rescueThreshold:0});
 const value=snapshot(s,'u1','g1');assert.equal(value.group.history.length,1);assert.equal(value.group.history[0].bets,undefined);assert.deepEqual(seasonHistory(s,'u1','g1',1).bets,[]);assert.throws(()=>seasonHistory(s,'u2','g2',1));
});
test('wallet history can be paged without discarding stored entries',()=>{
 const s=build();for(let i=0;i<130;i++)s.ledger.push({id:'entry-'+i,user:'u1',group:'g1',amount:1,kind:'test',at:Date.now()});
 const value=snapshot(s,'u1','g1');assert.equal(value.ledger.length,50);assert.equal(value.ledgerPage.hasMore,true);const next=ledgerPage(s,'u1','g1',value.ledgerPage.before);assert.equal(next.ledger.length,50);assert(!next.ledger.some(e=>value.ledger.some(v=>e.id===v.id)));assert.throws(()=>ledgerPage(s,'u2','g2'));assert(s.ledger.length>=130);
});
test('large settled activity is bounded but season archive retains every participant ticket',async()=>{
 const {activityPage}=await import('../src/engine.js');const s=build();s.bets=[];
 for(let i=0;i<130;i++)s.bets.push({id:'oldbet-'+i,user:i%2?'u1':'u2',group:'g1',stake:100,status:'lost',payout:0,legs:[{event:'e1',outcome:'home',odds:2}],at:Date.now()});
 const value=snapshot(s,'u1','g1');assert.equal(value.bets.length,50);assert(value.bets.every(b=>b.user==='u1'));assert.equal(value.activityPages.bets.hasMore,true);const older=activityPage(s,'u1','g1','bets',value.activityPages.bets.before);assert.equal(older.records.length,15);
 s.groups[0].end=Date.now()-1;startNextSeason(s,'u1','g1',{name:'New season',days:30,bankroll:100000,rescueAmount:0,rescueCount:0,rescueThreshold:0});assert.equal(s.groups[0].history[0].bets.length,130);assert.equal(seasonHistory(s,'u1','g1',1).bets.length,65);assert(seasonHistory(s,'u1','g1',1).bets.every(row=>row.user==='u1'));
});
test('archive API projection preserves every stored ticket but exposes only own sportsbook and ledger rows',()=>{
 const s=build();s.groups[0].history.push({season:0,bets:[{id:'own',user:'u1'},{id:'peer-private',user:'u2'}],ledger:[{id:'own-ledger',user:'u1'},{id:'peer-ledger',user:'u2'}],challenges:[],pools:[],ranking:[]});s.groups[0].history[0].season=1;
 const archive=seasonHistory(s,'u1','g1',1);assert.deepEqual(archive.bets.map(row=>row.id),['own']);assert.deepEqual(archive.ledger.map(row=>row.id),['own-ledger']);assert.equal(s.groups[0].history[0].bets.length,2);assert.equal(s.groups[0].history[0].ledger.length,2);
});
