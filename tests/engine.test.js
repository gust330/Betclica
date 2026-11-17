import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemo, execute, snapshot, settle, splitPot } from '../src/engine.js';

const fresh = () => createDemo(Date.now());
test('single bet reserves cents and pays the locked decimal odds exactly once', () => {
  const s = fresh(); const event = s.events[0];
  const b = execute(s, 'u1', {type:'bet', group:'g1', stake:2000, legs:[{event:event.id, outcome:'home'}]});
  assert.equal(s.wallets.g1.u1.cash, 98000);
  assert.equal(snapshot(s,'u1','g1').me.profit, 0);
  settle(s, event.id, 'home'); settle(s, event.id, 'home');
  assert.equal(s.wallets.g1.u1.cash, 98000 + Math.round(2000*b.odds));
});
test('rejects invalid, fractional, negative and overdraft stakes without mutation', () => {
  for (const stake of [-1, 0, 1.1, NaN, 100001, '2000']) {
    const s=fresh(); assert.throws(()=>execute(s,'u1',{type:'bet',group:'g1',stake,legs:[{event:s.events[0].id,outcome:'home'}]}));
    assert.equal(s.wallets.g1.u1.cash,100000);
  }
});
test('rejects live events and repeated-event accumulators', () => {
  const s=fresh(), e=s.events[0];
  assert.throws(()=>execute(s,'u1',{type:'bet',group:'g1',stake:1000,legs:[{event:e.id,outcome:'home'},{event:e.id,outcome:'away'}]}));
  e.start=Date.now()-1;
  assert.throws(()=>execute(s,'u1',{type:'bet',group:'g1',stake:1000,legs:[{event:e.id,outcome:'home'}]}));
});
test('void accumulator leg is removed from payout', () => {
  const s=fresh(); const [a,b]=s.events;
  const bet=execute(s,'u1',{type:'bet',group:'g1',stake:1000,legs:[{event:a.id,outcome:'home'},{event:b.id,outcome:'away'}]});
  settle(s,a.id,'void'); settle(s,b.id,'away');
  assert.equal(bet.payout, Math.round(1000*b.outcomes.away));
});
test('challenge reserves both sides, cannot be self accepted, draw refunds both', () => {
  const s=fresh(); const c=execute(s,'u1',{type:'challenge',group:'g1',stake:2000,event:s.events[0].id,outcome:'home'});
  assert.throws(()=>execute(s,'u1',{type:'accept',group:'g1',id:c.id}));
  const before=s.wallets.g1.u2.cash;
  execute(s,'u2',{type:'accept',group:'g1',id:c.id});
  assert.equal(s.wallets.g1.u2.cash,before-2000);
  settle(s,c.event,'draw'); assert.equal(s.wallets.g1.u1.cash,100000); assert.equal(s.wallets.g1.u2.cash,before);
});
test('pool split conserves every cent and only rewards winners', () => {
  const payments=splitPot(101,[{id:'a',weight:1},{id:'b',weight:1},{id:'c',weight:1}]);
  assert.equal(Object.values(payments).reduce((a,b)=>a+b,0),101);
  assert.deepEqual(payments,{a:34,b:34,c:33});
});
test('groups isolate balances and outsiders cannot mutate another group', () => {
  const s=fresh(); assert.throws(()=>execute(s,'unknown',{type:'message',group:'g1',text:'hi'}));
  const initial=s.wallets.g2.u1.cash;
  execute(s,'u1',{type:'bet',group:'g1',stake:1000,legs:[{event:s.events[0].id,outcome:'away'}]});
  assert.equal(s.wallets.g2.u1.cash,initial);
});
test('rescue money cannot create profit or be claimed with reserved assets', () => {
  const s=fresh(); s.wallets.g1.u1.cash=0;
  execute(s,'u1',{type:'rescue',group:'g1'});
  assert.equal(snapshot(s,'u1','g1').me.profit,-100000);
  assert.throws(()=>execute(s,'u1',{type:'rescue',group:'g1'}));
});
test('boost applies to profit only and can only be redeemed once', () => {
  const s=fresh(); const e=s.events[0];
  const b=execute(s,'u1',{type:'bet',group:'g1',stake:2000,boost:true,legs:[{event:e.id,outcome:'home'}]});
  assert.throws(()=>execute(s,'u1',{type:'bet',group:'g1',stake:1000,boost:true,legs:[{event:s.events[1].id,outcome:'away'}]}));
  settle(s,e.id,'home'); assert.equal(b.payout,Math.round(2000+2000*(b.odds-1)*1.1));
});
test('chat receipt, reply and reactions persist, arbitrary receipts rejected', () => {
  const s=fresh(); const m=execute(s,'u1',{type:'message',group:'g1',text:'Vamos!'});
  execute(s,'u2',{type:'message',group:'g1',text:'Bora',reply:m.id});
  execute(s,'u2',{type:'react',group:'g1',id:m.id,emoji:'🔥'});
  assert.deepEqual(m.reactions['🔥'],['u2']);
  assert.throws(()=>execute(s,'u1',{type:'message',group:'g1',text:'x',receipt:'fake'}));
});

test('proportional pool distributes losing stakes and conserves balances', () => {
  const s=fresh(),e=s.events[0];const p=execute(s,'u1',{type:'pool',group:'g1',title:'Clássico',format:'match',events:[e.id],entry:1000});
  for(const [u,stake,outcome] of [['u1',1000,'home'],['u2',2000,'home'],['u3',3000,'away']]) execute(s,u,{type:'enter',group:'g1',id:p.id,stake,picks:[{event:e.id,outcome}]});
  settle(s,e.id,'home');assert.deepEqual(p.payments,{u1:2000,u2:4000});
  assert.equal(snapshot(s,'u1','g1').me.profit,1000);
});
test('matchday ties share the pot and void games do not score', () => {
  const s=fresh(),[a,b]=s.events;const p=execute(s,'u1',{type:'pool',group:'g1',title:'Jornada',format:'matchday',events:[a.id,b.id],entry:1000});
  for(const u of ['u1','u2'])execute(s,u,{type:'enter',group:'g1',id:p.id,picks:[{event:a.id,outcome:'home'},{event:b.id,outcome:'away'}]});
  settle(s,a.id,'home');assert.equal(p.status,'open');settle(s,b.id,'void');assert.deepEqual(p.payments,{u1:1000,u2:1000});
});
test('pool with no winners refunds all entries', () => {
  const s=fresh(),e=s.events[0];const p=execute(s,'u1',{type:'pool',group:'g1',title:'Clássico',format:'match',events:[e.id],entry:1000});
  execute(s,'u1',{type:'enter',group:'g1',id:p.id,stake:1000,picks:[{event:e.id,outcome:'home'}]});settle(s,e.id,'away');assert.equal(p.status,'void');assert.equal(s.wallets.g1.u1.cash,100000);
});
test('midseason rescue changes need majority and expire at 48 hours', () => {
  const s=fresh();const v=execute(s,'u1',{type:'propose',group:'g1',changes:{rescueCount:3}});
  execute(s,'u2',{type:'vote',group:'g1',id:v.id});execute(s,'u3',{type:'vote',group:'g1',id:v.id});assert.equal(s.groups[0].rescueCount,2);
  execute(s,'u4',{type:'vote',group:'g1',id:v.id});assert.equal(s.groups[0].rescueCount,3);
  const expired=execute(s,'u1',{type:'propose',group:'g1',changes:{rescueCount:4}});expired.expires=Date.now()-1;
  assert.throws(()=>execute(s,'u2',{type:'vote',group:'g1',id:expired.id}));
});
test('pool cannot accept a ticket with duplicate predictions', () => {
  const s=fresh(),[a,b]=s.events;const p=execute(s,'u1',{type:'pool',group:'g1',title:'Jornada',format:'matchday',events:[a.id,b.id],entry:1000});
  assert.throws(()=>execute(s,'u1',{type:'enter',group:'g1',id:p.id,picks:[{event:a.id,outcome:'home'},{event:a.id,outcome:'away'}]}));assert.equal(s.wallets.g1.u1.cash,100000);
});
test('season cutoff prevents new betting', () => {
  const s=fresh();s.groups[0].end=Date.now()-1;assert.throws(()=>execute(s,'u1',{type:'bet',group:'g1',stake:1000,legs:[{event:s.events[0].id,outcome:'home'}]}));
});
test('half-cent returns round correctly despite binary decimal representation', () => {
  const s=fresh(),e=s.events.find(e=>e.id==='e4');e.outcomes.away=2.05;
  const b=execute(s,'u1',{type:'bet',group:'g1',stake:30,legs:[{event:e.id,outcome:'away'}]});
  settle(s,e.id,'away');assert.equal(b.payout,62);
});
