import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPostgresStore} from '../src/storage.js';
import {initialState} from '../src/application.js';
import {backupPostgres,restorePostgres} from '../scripts/database-backup.mjs';

const url=process.env.TEST_DATABASE_URL;
if(!url||!/^(localhost|127\.0\.0\.1)$/.test(new URL(url).hostname)||!new URL(url).pathname.endsWith('_test'))throw new Error('Set TEST_DATABASE_URL to a disposable local database ending in _test.');

test('backup restores exact application/auth data only after an explicit apply into an empty database',async()=>{
 const store=await createPostgresStore(url,{migrate:true,initial:initialState(false)}),dir=mkdtempSync(join(tmpdir(),'betclica-backup-')),file=join(dir,'recovery.json');
 const clear=async()=>{for(const table of ['sessions','codes','auth_limits','oauth','jobs'])await store.db.query(`DELETE FROM ${table}`);await store.db.query('UPDATE app SET body=?,revision=0 WHERE id=1',[JSON.stringify(initialState(false))]);};
 try{
  await clear();const source=initialState();source.users[0].email='backup@example.test';source.groups[0].history=[{season:0,bets:[{id:'archived'}]}];source.operations=[{id:'saved-retry',user:'u1',at:Date.now(),result:{id:'accepted'}}];
  await store.db.query('UPDATE app SET body=?,revision=7 WHERE id=1',[JSON.stringify(source)]);
  await store.db.query('INSERT INTO sessions(token,user,demo,expires) VALUES(?,?,?,?)',['token-hash','u1',0,Date.now()+60000]);
  await store.db.query('INSERT INTO codes(id,email,hash,expires,attempts,created) VALUES(?,?,?,?,?,?)',['code-id','backup@example.test','code-hash',Date.now()+60000,1,Date.now()]);
  await store.db.query('INSERT INTO auth_limits(key,count,reset) VALUES(?,?,?)',['limit',2,Date.now()+60000]);
  await store.db.query('INSERT INTO oauth(state,nonce,verifier,expires) VALUES(?,?,?,?)',['state','nonce','verifier',Date.now()+60000]);
  await store.acquireLease('feed',60000);
  const result=await backupPostgres(file,{connectionString:url});assert.equal(result.users,6);assert.equal(statSync(file).mode&0o777,0o600);
  assert.equal(JSON.parse(readFileSync(file)).tables.jobs,undefined,'In-flight leases must not survive recovery');
  await assert.rejects(()=>backupPostgres(file,{connectionString:url}),e=>e.code==='EEXIST');
  await clear();const preview=await restorePostgres(file,{connectionString:url});assert.equal(preview.applied,false);assert.equal((await store.read()).users.length,0);assert.equal((await store.db.query('SELECT * FROM sessions')).rowCount,0);
  assert.equal((await restorePostgres(file,{connectionString:url,apply:true})).applied,true);assert.deepEqual(await store.read(),source);
  assert.equal((await store.db.query('SELECT * FROM sessions')).rows[0].token,'token-hash');assert.equal((await store.db.query('SELECT * FROM codes')).rows[0].attempts,1);assert.equal((await store.db.query('SELECT * FROM auth_limits')).rows[0].count,2);assert.equal((await store.db.query('SELECT * FROM oauth')).rows[0].verifier,'verifier');assert.equal((await store.db.query('SELECT * FROM jobs')).rowCount,0);
  await assert.rejects(()=>restorePostgres(file,{connectionString:url,apply:true}),e=>e.code==='DESTINATION_NOT_EMPTY');assert.deepEqual(await store.read(),source);
  await clear();await store.db.query('INSERT INTO auth_limits(key,count,reset) VALUES(?,?,?)',['new-login',1,Date.now()+60000]);
  await assert.rejects(()=>restorePostgres(file,{connectionString:url,apply:true}),e=>e.code==='DESTINATION_NOT_EMPTY');assert.equal((await store.db.query('SELECT * FROM auth_limits')).rowCount,1);
  await clear();const damaged=JSON.parse(readFileSync(file));damaged.tables.app[0].body='{}';const corrupt=join(dir,'corrupt.json');writeFileSync(corrupt,JSON.stringify(damaged));
  await assert.rejects(()=>restorePostgres(corrupt,{connectionString:url,apply:true}),e=>e.code==='INVALID_BACKUP');assert.equal((await store.read()).users.length,0);
 }finally{await store.close();rmSync(dir,{recursive:true,force:true});}
});
