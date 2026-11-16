import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {createPostgresStore,createSqliteStore} from '../src/storage.js';
import {initialState,createApplication} from '../src/application.js';
import {Auth} from '../src/auth.js';import {importSqlite} from '../scripts/import-sqlite.mjs';
import {executeOnce} from '../src/operations.js';import {execute} from '../src/engine.js';import {randomUUID} from 'node:crypto';
import {createDemo,settle} from '../src/engine.js';
import {upgradeState} from '../src/leagues.js';
const url=process.env.TEST_DATABASE_URL;
if(!url)throw new Error('Set TEST_DATABASE_URL to a disposable Postgres database; this test replaces its betclica_* tables.');
if(!/^(localhost|127\.0\.0\.1)$/.test(new URL(url).hostname)||!new URL(url).pathname.endsWith('_test'))throw new Error('Tests require a local database ending in _test.');
test('Postgres: concurrent wallets, rollback, atomic auth, leases, cold instances and safe import',async()=>{
 const a=await createPostgresStore(url,{migrate:true}),b=await createPostgresStore(url);const temp=mkdtempSync(join(tmpdir(),'betclica-import-'));
 try{
  await a.db.query('UPDATE app SET body=? WHERE id=1',[JSON.stringify(initialState())]);
  if(!(await a.db.query('SELECT 1 FROM app')).rowCount)await a.db.query('INSERT INTO app(id,body) VALUES(1,?)',[JSON.stringify(initialState())]);
  for(const table of ['sessions','codes','auth_limits','oauth','jobs'])await a.db.query(`DELETE FROM ${table}`);
  await Promise.all(Array.from({length:24},(_,i)=>(i%2?a:b).mutate(s=>{assert(s.wallets.g1.u1.cash>=1000);s.wallets.g1.u1.cash-=1000;})));
  assert.equal((await b.read()).wallets.g1.u1.cash,76000);
  await assert.rejects(()=>b.mutate(s=>{s.wallets.g1.u1.cash=0;throw new Error('rollback');}));assert.equal((await a.read()).wallets.g1.u1.cash,76000);
  const command={type:'bet',group:'g1',stake:1000,legs:[{event:'e1',outcome:'home'}],operation:{id:randomUUID(),createdAt:Date.now()}};
  const accepted=await Promise.all([a,b].map(store=>store.mutate(s=>executeOnce(s,'u1',command,()=>execute(s,'u1',command)))));
  assert.equal(accepted[0].result.id,accepted[1].result.id);assert.equal((await a.read()).bets.length,1);assert.equal((await b.read()).wallets.g1.u1.cash,75000);
  const sent=[],auth=new Auth(a.db,{secret:'test-only-secret-with-enough-entropy',send:async m=>sent.push(m)}),other=new Auth(b.db,{secret:auth.secret});
  const code=await auth.requestCode('friend@example.com','test');const consumed=await Promise.allSettled([auth.verifyCode(code,sent[0].code),other.verifyCode(code,sent[0].code)]);assert.equal(consumed.filter(r=>r.status==='fulfilled').length,1);
  const rates=await Promise.allSettled(Array.from({length:8},(_,i)=>(i%2?auth:other).rate('race',3,60000)));assert.equal(rates.filter(r=>r.status==='fulfilled').length,3);
  const leases=await Promise.all([a.acquireLease('feed',60000),b.acquireLease('feed',60000)]);assert.equal(leases.filter(Boolean).length,1);const lease=leases.find(Boolean);await a.releaseLease('feed','wrong');assert.equal(await b.acquireLease('feed',60000),null);await b.releaseLease('feed',lease.token);
  const token=await auth.createSession('u1',false);assert.equal((await other.session(token)).user,'u1');
  const app=await createApplication({env:{VERCEL:'1',VERCEL_URL:'betclica-test.vercel.app',AUTH_SECRET:auth.secret},store:b});assert.equal(app.store.kind,'postgres');assert.equal((await app.store.read()).wallets.g1.u1.cash,75000);
  const previous={...process.env};Object.assign(process.env,{VERCEL:'1',VERCEL_URL:'betclica-test.vercel.app',PUBLIC_ORIGIN:'https://betclica-test.vercel.app',DATABASE_URL:url,AUTH_SECRET:auth.secret});
  try{
   const {default:handler}=await import('../api/handler.js');
   for(const path of ['/healthz','/api/handler?_bc_route=/healthz','/api/handler?_bc_route=/api/bootstrap']){let status,data;await handler({url:path,method:'GET',headers:{host:'betclica-test.vercel.app'}},{setHeader(){},writeHead(s){status=s;},end(value){data=JSON.parse(value);}});assert.equal(status,200);assert(data.ok||data.config.production);}
  }finally{for(const k of Object.keys(process.env))if(!(k in previous))delete process.env[k];Object.assign(process.env,previous);}
  const source=await createSqliteStore(join(temp,'source.sqlite'),initialState());const localAuth=new Auth(source.db,{secret:auth.secret});const old=await localAuth.createSession('u1',true);await source.close();
  await assert.rejects(()=>importSqlite(join(temp,'source.sqlite'),{connectionString:url,apply:true}),/contains application data/);
  await a.db.query('UPDATE app SET body=? WHERE id=1',[JSON.stringify(initialState(false))]);await a.db.query('DELETE FROM sessions');
  const preview=await importSqlite(join(temp,'source.sqlite'),{connectionString:url});assert.equal(preview.applied,false);assert.equal((await a.read()).users.length,0);
  assert.equal((await importSqlite(join(temp,'source.sqlite'),{connectionString:url,apply:true})).applied,true);assert.equal((await a.read()).users.length,6);assert.equal((await auth.session(old)).user,'u1');
  await assert.rejects(()=>importSqlite(join(temp,'source.sqlite'),{connectionString:url,apply:true}),/refusing to overwrite/);
 }finally{await a.close();await b.close();rmSync(temp,{recursive:true,force:true});}
});
test('Postgres: concurrent mixed-market replay and late scorer/stat delivery debit/pay exactly once',async()=>{
 const a=await createPostgresStore(url,{migrate:true}),b=await createPostgresStore(url);
 try{
  await a.mutate(s=>Object.assign(s,upgradeState(createDemo()),{operations:[]}));
  const command={type:'bet',group:'g1',stake:1000,legs:[{event:'e1',outcome:'player:espn:900000001:goals:over:0.5'},{event:'e2',outcome:'btts:yes'},{event:'e3',outcome:'stat_total:corners:total:over:9.5'}],operation:{id:randomUUID(),createdAt:Date.now()}};
  const [first,replay]=await Promise.all([a,b].map(store=>store.mutate(s=>executeOnce(s,'u1',command,()=>execute(s,'u1',command)))));
  assert.equal(first.result.id,replay.result.id);assert.equal((await a.read()).wallets.g1.u1.cash,99000);
  await a.mutate(s=>{settle(s,'e1',{winner:'home',home:2,away:0});settle(s,'e2',{winner:'home',home:2,away:1});settle(s,'e3',{winner:'home',home:1,away:0});});
  assert.equal((await a.read()).bets[0].status,'pending');
  const result={winner:'home',home:2,away:0,players:{'espn:900000001':{appeared:true,goals:1}}};
  await Promise.all([a,b].map(store=>store.mutate(s=>settle(s,'e1',result))));
  assert.equal((await a.read()).bets[0].status,'pending');
  await Promise.all([a,b].map(store=>store.mutate(s=>settle(s,'e3',{winner:'home',home:1,away:0,stats:{corners:{home:4,away:6}}}))));
  const final=await a.read();assert.equal(final.bets.length,1);assert.equal(final.bets[0].payout,8085);assert.equal(final.wallets.g1.u1.cash,107085);assert.equal(final.ledger.filter(row=>row.kind==='payout').length,1);
 }finally{await a.close();await b.close();}
});
