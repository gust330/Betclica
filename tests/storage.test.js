import test from 'node:test';import assert from 'node:assert/strict';
import {createSqliteStore,postgresSQL,postgresConnectionOptions} from '../src/storage.js';
import {rootCertificates} from 'node:tls';
import {createDemo} from '../src/engine.js';
test('atomic mutations reload current state and roll back rejected changes',async()=>{const s=await createSqliteStore(':memory:',createDemo());await s.mutate(v=>{v.wallets.g1.u1.cash-=1000;});await assert.rejects(()=>s.mutate(v=>{v.wallets.g1.u1.cash=0;throw new Error('reject');}));assert.equal((await s.read()).wallets.g1.u1.cash,99000);await s.close();});
test('job leases exclude another worker and old owners cannot release a new lease',async()=>{const s=await createSqliteStore(':memory:',createDemo());const a=await s.acquireLease('feed',60000);assert(a);assert.equal(await s.acquireLease('feed',60000),null);await s.releaseLease('feed','wrong');assert.equal(await s.acquireLease('feed',60000),null);await s.releaseLease('feed',a.token);assert(await s.acquireLease('feed',60000));await s.close();});
test('Postgres uses placeholders and dedicated table names',()=>{assert.equal(postgresSQL('SELECT * FROM sessions WHERE token=? AND expires>?'),'SELECT * FROM betclica_sessions WHERE token=$1 AND expires>$2');});
test('provider CA remains verified and URL SSL settings cannot replace it',()=>{
 const cert=rootCertificates[0];const options=postgresConnectionOptions('postgresql://example.invalid/db?sslmode=require&sslrootcert=ignored&application_name=check',cert.replace(/\n/g,'\\n'));
 assert.equal(options.ssl.ca,cert);assert.equal(options.ssl.rejectUnauthorized,true);
 const url=new URL(options.connectionString);assert.equal(url.searchParams.has('sslmode'),false);assert.equal(url.searchParams.has('sslrootcert'),false);assert.equal(url.searchParams.get('application_name'),'check');
 assert.throws(()=>postgresConnectionOptions('postgresql://example.invalid/db','invalid certificate'),{code:'INVALID_DATABASE_SSL_CA'});
 assert.deepEqual(postgresConnectionOptions('postgresql://example.invalid/db',''),{connectionString:'postgresql://example.invalid/db'});
});
