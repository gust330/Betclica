import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createPostgresStore} from '../src/storage.js';import {initialState} from '../src/application.js';import {execute,snapshot,recalculateGroup} from '../src/engine.js';import {executeOnce} from '../src/operations.js';import {verifyCasinoRound} from '../public/casino-verify.js';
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
