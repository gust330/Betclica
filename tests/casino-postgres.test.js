import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createPostgresStore} from '../src/storage.js';import {initialState} from '../src/application.js';import {execute,snapshot,recalculateGroup} from '../src/engine.js';import {executeOnce} from '../src/operations.js';import {verifyCasinoRound} from '../public/casino-verify.js';
import {crashTime} from '../public/crash-rules.js';
const url=process.env.TEST_DATABASE_URL;
if(!url||!['localhost','127.0.0.1'].includes(new URL(url).hostname)||!new URL(url).pathname.endsWith('_test'))throw new Error('Use a disposable localhost database ending in _test.');
test('Postgres casino: cold stores serialize one round, replay once and preserve wallet accounting',async()=>{
 const a=await createPostgresStore(url,{migrate:true,initial:initialState()}),b=await createPostgresStore(url);
 try{
  await a.db.query('UPDATE app SET body=?,revision=0 WHERE id=1',[JSON.stringify(initialState())]);
  const round=(await a.mutate(s=>execute(s,'u1',{type:'casinoPrepare',group:'g1'}))).result;
  const command={type:'casinoPlay',group:'g1',season:1,game:'coin',settings:{side:'heads'},stake:1000,round:round.id,commitment:round.commitment,clientSeed:'ab'.repeat(32),operation:{id:randomUUID(),createdAt:Date.now()}};
  const replay=await Promise.all([a,b].map(store=>store.mutate(s=>executeOnce(s,'u1',command,()=>execute(s,'u1',command)))));assert.deepEqual(replay[0].result,replay[1].result);assert(await verifyCasinoRound(replay[0].result));
  let s=await b.read();assert.equal(s.ledger.filter(l=>l.kind==='casino-stake').length,1);assert.equal(s.wallets.g1.u1.cash,99000+replay[0].result.payout);assert.equal(snapshot(s,'u1','g1').me.byMode.casino,replay[0].result.payout-1000);
  const next=(await b.mutate(s=>execute(s,'u1',{type:'casinoPrepare',group:'g1'}))).result;
  const race=await Promise.allSettled([a,b].map(store=>{const c={...command,round:next.id,commitment:next.commitment,operation:{id:randomUUID(),createdAt:Date.now()}};return store.mutate(s=>executeOnce(s,'u1',c,()=>execute(s,'u1',c)));}));assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  s=await a.read();const expected=s.wallets.g1.u1.cash,ledger=s.ledger.length;assert.equal(s.ledger.filter(l=>l.kind==='casino-stake').length,2);
  await assert.rejects(()=>b.mutate(state=>{const prepared=execute(state,'u1',{type:'casinoPrepare',group:'g1'});execute(state,'u1',{...command,round:prepared.id,commitment:prepared.commitment});throw new Error('rollback after draw');}));
  assert.equal((await a.read()).wallets.g1.u1.cash,expected);assert.equal((await a.read()).ledger.length,ledger);
  await a.mutate(state=>recalculateGroup(state,'g1'));assert.equal((await b.read()).wallets.g1.u1.cash,expected);assert.equal((await b.read()).wallets.g2.u1.cash,100000);
 }finally{await a.close();await b.close();}
});
test('Postgres live Crash survives cold reads, correction replay, racing cashouts and transaction rollback',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});
 const a=await createPostgresStore(url),b=await createPostgresStore(url);
 try{
  await a.db.query('UPDATE app SET body=?,revision=0 WHERE id=1',[JSON.stringify(initialState())]);
  const prepared=(await a.mutate(s=>execute(s,'u1',{type:'casinoPrepare',group:'g1'}))).result;
  const start={type:'casinoCrashStart',rulesVersion:3,group:'g1',game:'crash',season:1,round:prepared.id,commitment:prepared.commitment,clientSeed:'ab'.repeat(32),stake:1000,settings:{auto:0},operation:{id:randomUUID(),createdAt:Date.now()}};
  const entries=await Promise.all([a,b].map(store=>store.mutate(s=>executeOnce(s,'u1',start,()=>execute(s,'u1',start)))));assert.deepEqual(entries[0].result,entries[1].result);assert(!('outcome'in entries[0].result));
  let state=await b.read();assert.equal(state.ledger.filter(l=>l.kind==='casino-stake').length,1);assert.equal(snapshot(state,'u1','g1').me.reserved,1000);
  await b.mutate(s=>recalculateGroup(s,'g1'));assert.equal((await a.read()).wallets.g1.u1.cash,99000);
  t.mock.timers.setTime(crashTime(entries[0].result.startedAt,50,3));
  const cashouts=await Promise.all([a,b].map(store=>{const c={type:'casinoCrashCashout',round:prepared.id,group:'g1',season:1,operation:{id:randomUUID(),createdAt:Date.now()}};return store.mutate(s=>executeOnce(s,'u1',c,()=>execute(s,'u1',c)));}));
  assert.deepEqual(cashouts[0].result,cashouts[1].result);assert(await verifyCasinoRound(cashouts[0].result,prepared.commitment,start));state=await a.read();assert.equal(state.wallets.g1.u1.cash,99000+cashouts[0].result.payout);assert.equal(snapshot(state,'u1','g1').me.reserved,0);
  const before=state.wallets.g1.u1.cash;
  await assert.rejects(()=>a.mutate(s=>{const p=execute(s,'u1',{type:'casinoPrepare',group:'g1'});execute(s,'u1',{...start,round:p.id,commitment:p.commitment});throw new Error('Rollback live stake');}));
  state=await b.read();assert.equal(state.wallets.g1.u1.cash,before);assert.equal(state.casinoRounds.filter(r=>r.status==='running').length,0);assert.equal(state.ledger.filter(l=>l.kind==='casino-stake').length,1);
 }finally{await a.close();await b.close();}
});
