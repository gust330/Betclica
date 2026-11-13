import test from 'node:test';import assert from 'node:assert/strict';
import {createSqliteStore,postgresSQL} from '../src/storage.js';
import {createDemo} from '../src/engine.js';
test('atomic mutations reload current state and roll back rejected changes',async()=>{const s=await createSqliteStore(':memory:',createDemo());await s.mutate(v=>{v.wallets.g1.u1.cash-=1000;});await assert.rejects(()=>s.mutate(v=>{v.wallets.g1.u1.cash=0;throw new Error('reject');}));assert.equal((await s.read()).wallets.g1.u1.cash,99000);await s.close();});
test('job leases exclude another worker and old owners cannot release a new lease',async()=>{const s=await createSqliteStore(':memory:',createDemo());const a=await s.acquireLease('feed',60000);assert(a);assert.equal(await s.acquireLease('feed',60000),null);await s.releaseLease('feed','wrong');assert.equal(await s.acquireLease('feed',60000),null);await s.releaseLease('feed',a.token);assert(await s.acquireLease('feed',60000));await s.close();});
test('Postgres uses placeholders and dedicated table names',()=>{assert.equal(postgresSQL('SELECT * FROM sessions WHERE token=? AND expires>?'),'SELECT * FROM betclica_sessions WHERE token=$1 AND expires>$2');});
