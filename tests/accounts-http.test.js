import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createSqliteStore} from '../src/storage.js';import {createApplication,initialState} from '../src/application.js';import {Auth} from '../src/auth.js';import {createGroup,joinGroup} from '../src/leagues.js';import {execute} from '../src/engine.js';import {executeOnce} from '../src/operations.js';
const env={NODE_ENV:'test',PORT:'4396',PUBLIC_ORIGIN:'http://127.0.0.1:4396',AUTH_SECRET:'fixture-secret-which-is-not-for-production',SUPPORT_EMAIL:'help@example.test'};
async function fixture(){
 const state=initialState(false);state.users.push({id:'a',name:'Account A',email:'a@example.test',initials:'AA',color:'lime'},{id:'b',name:'Account B',email:'b@example.test',initials:'BB',color:'blue'});
 const g=createGroup(state,'a',{name:'Real private group',bankroll:100000,days:30,rescueCount:0,rescueAmount:0,rescueThreshold:0});joinGroup(state,'b',g.invite);
 const store=await createSqliteStore(':memory:',state),auth=new Auth(store.db,{secret:env.AUTH_SECRET}),tokens={a:await auth.createSession('a',false),a2:await auth.createSession('a',false),b:await auth.createSession('b',false)},app=await createApplication({env,store});
 const call=async(path,body,user='a',origin=env.PUBLIC_ORIGIN)=>{let status,headers={},value;await app.handler({url:path,method:body?'POST':'GET',headers:{host:'127.0.0.1:4396',...tokens[user]?{cookie:'betclica='+tokens[user]}:{},origin,'x-bancada-client':'web'},...body?{body}:{}},{setHeader(k,v){headers[k]=v;},writeHead(s,h){status=s;Object.assign(headers,h);},end(text){value=JSON.parse(text);}});return {status,headers,value};};
 return {store,auth,tokens,g,app,call};
}
test('export is authenticated and account-scoped; removal revokes all sessions/codes and blocks cached commands',async()=>{
 const f=await fixture();try{
  assert.equal((await f.call('/api/account/export',null,'missing')).status,401);const data=await f.call('/api/account/export?user=b');assert.equal(data.status,200);assert.equal(data.value.account.id,'a');assert(!JSON.stringify(data.value).includes('b@example.test'));assert.equal(data.headers['Cache-Control'],'no-store');assert(data.headers['Content-Disposition'].includes('attachment'));
  assert.equal((await f.call('/api/bootstrap')).value.config.supportEmail,'help@example.test');
  await f.store.mutate(s=>s.users.push({id:'outsider',name:'Outsider',initials:'OU',color:'silver'}));f.tokens.outsider=await f.auth.createSession('outsider',false);const denied=await f.call('/api/command',{group:f.g.id,season:999,type:'message',text:'Probe',operation:{id:randomUUID(),createdAt:Date.now()}},'outsider');assert.equal(denied.status,400);assert.notEqual(denied.value.reason,'season_changed','Foreign league membership is checked before its season');
  const transfer={group:f.g.id,season:1,type:'transferHost',target:'b',operation:{id:randomUUID(),createdAt:Date.now()}};assert.equal((await f.call('/api/command',transfer)).status,200);assert.equal((await f.call('/api/command',transfer)).status,200);
  const message={group:f.g.id,season:1,type:'message',text:'Remove this authored text',operation:{id:randomUUID(),createdAt:Date.now()}};assert.equal((await f.call('/api/command',message)).status,200);
  await f.store.db.query('INSERT INTO codes(id,email,hash,expires,attempts,created) VALUES(?,?,?,?,?,?)',['fixture-code','a@example.test','hash',Date.now()+60000,0,Date.now()]);
  assert.equal((await f.call('/api/account/delete',{confirm:'ELIMINAR'},'a','https://foreign.example')).status,403);assert.equal((await f.call('/api/account/delete',{confirm:'wrong'})).status,400);assert.equal((await f.call('/api/bootstrap')).value.account.id,'a');
  const removed=await f.call('/api/account/delete',{confirm:'ELIMINAR',user:'b'});assert.equal(removed.status,200);assert(removed.headers['Set-Cookie'].includes('Max-Age=0'));assert.equal(await f.auth.session(f.tokens.a),null);assert.equal(await f.auth.session(f.tokens.a2),null);assert.equal((await f.store.db.query('SELECT * FROM codes WHERE email=?',['a@example.test'])).rowCount,0);
  assert.equal((await f.call('/api/account/export')).status,401);assert.equal((await f.call('/api/command',message)).status,401);assert.equal((await f.call('/api/bootstrap',null,'b')).value.account.id,'b');const peer=await f.call('/api/state?group='+f.g.id,null,'b');assert.equal(peer.status,200);assert(!JSON.stringify(peer.value).includes('Remove this authored text'));assert.equal(peer.value.group.host,'b');assert.equal(peer.value.ranking.length,1);
 }finally{await f.store.close();}
});
test('durable deletion rejects an old session even when SQL session cleanup fails after the state commit',async()=>{
 const f=await fixture();try{
  await f.store.mutate(s=>{s.groups[0].host='b';});const query=f.store.db.query;f.store.db.query=async(sql,...args)=>{if(sql==='DELETE FROM sessions WHERE user=?')throw Object.assign(new Error('fixture cleanup unavailable'),{code:'TEST_FAILURE'});return query(sql,...args);};
  assert.equal((await f.call('/api/account/delete',{confirm:'ELIMINAR'})).status,503);assert((await f.store.read()).users.find(u=>u.id==='a').deletedAt);
  assert.equal((await f.call('/api/bootstrap')).value.account,null);assert.equal((await f.call('/api/account/export',null,'a2')).status,401);assert.equal((await f.call('/api/account',{name:'resurrect',color:'lime'},'a2')).status,401);
 }finally{await f.store.close();}
});
test('demo users cannot remove shared sample accounts and expired auth records are removed by maintenance',async()=>{
 const store=await createSqliteStore(':memory:',initialState()),auth=new Auth(store.db,{secret:env.AUTH_SECRET}),token=await auth.createSession('u1',true),app=await createApplication({env,store});let status;
 try{
  await app.handler({method:'POST',url:'/api/account/delete',headers:{host:'127.0.0.1:4396',origin:env.PUBLIC_ORIGIN,'x-bancada-client':'web',cookie:'betclica='+token},body:{confirm:'ELIMINAR'}},{setHeader(){},writeHead(s){status=s;},end(){}});assert.equal(status,400);assert.equal((await store.read()).users[0].deletedAt,undefined);
  await store.db.query('INSERT INTO codes VALUES(?,?,?,?,?,?)',['expired','old@example.test','hash',0,0,0]);await store.db.query('INSERT INTO oauth VALUES(?,?,?,?)',['expired','nonce','verifier',0]);await app.maintenance();assert.equal((await store.db.query('SELECT * FROM codes')).rowCount,0);assert.equal((await store.db.query('SELECT * FROM oauth')).rowCount,0);
 }finally{await store.close();}
});
test('a verified sign-in with a removed email creates a new ID without reclaiming old wallets',async()=>{
 const f=await fixture();try{
  await f.store.mutate(s=>{s.groups[0].host='b';});assert.equal((await f.call('/api/account/delete',{confirm:'ELIMINAR'})).status,200);
  await f.store.db.query('INSERT INTO codes VALUES(?,?,?,?,?,?)',['new-proof','a@example.test',f.auth.mac('new-proof:123456'),Date.now()+60000,0,Date.now()]);const login=await f.call('/api/auth/verify',{request:'new-proof',code:'123456'},'missing');assert.equal(login.status,200);f.tokens.recreated=login.headers['Set-Cookie'].match(/betclica=([a-f0-9]+)/)[1];
  const next=(await f.call('/api/bootstrap',null,'recreated')).value;assert.notEqual(next.account.id,'a');assert.equal(next.groups.length,0);assert.equal((await f.store.read()).wallets[f.g.id].a.cash,100000);
 }finally{await f.store.close();}
});
