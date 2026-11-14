import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createPostgresStore} from '../src/storage.js';import {createApplication,initialState} from '../src/application.js';import {Auth} from '../src/auth.js';import {createGroup,joinGroup} from '../src/leagues.js';import {execute} from '../src/engine.js';import {executeOnce} from '../src/operations.js';
const url=process.env.TEST_DATABASE_URL;
if(!url||!/^(localhost|127\.0\.0\.1)$/.test(new URL(url).hostname)||!new URL(url).pathname.endsWith('_test'))throw new Error('Use only a disposable local database ending in _test.');
test('Postgres removal fences a previously authenticated in-flight command and a late-created session',{timeout:15000},async()=>{
 const state=initialState(false);state.users.push({id:'host',name:'Host',email:'host@example.test',initials:'HO',color:'lime'},{id:'removed',name:'Removed',email:'removed@example.test',initials:'RE',color:'blue'});
 const group=createGroup(state,'host',{name:'Account race test',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});joinGroup(state,'removed',group.invite);state.events.push({id:'race-event',demo:false,home:'One',away:'Two',sport:'football',league:'Fixture',start:Date.now()+3600000,updated:Date.now(),outcomes:{home:2,draw:3,away:4},result:null});
 const a=await createPostgresStore(url,{migrate:true,initial:state}),b=await createPostgresStore(url);let release;
 try{
  for(const table of ['sessions','codes','auth_limits','oauth','jobs'])await a.db.query(`DELETE FROM ${table}`);await a.db.query('UPDATE app SET body=? WHERE id=1',[JSON.stringify(state)]);
  const env={VERCEL:'1',PUBLIC_ORIGIN:'https://betclica-test.vercel.app',AUTH_SECRET:'fixture-secret-for-account-concurrency'},auth=new Auth(a.db,{secret:env.AUTH_SECRET}),token=await auth.createSession('removed',false);
  const command={type:'bet',season:1,group:group.id,stake:1000,legs:[{event:'race-event',outcome:'home',odds:2}],operation:{id:randomUUID(),createdAt:Date.now()}};await a.mutate(s=>executeOnce(s,'removed',command,()=>execute(s,'removed',command)));
  let entered;const atMutation=new Promise(resolve=>entered=resolve),gate=new Promise(resolve=>release=resolve);
  const slow={...b,async mutate(fn,lease){entered();await gate;return b.mutate(fn,lease);}},slowApp=await createApplication({env,store:slow}),normal=await createApplication({env,store:a});
  async function call(app,path,body,cookie=token){let status,value;await app.handler({url:path,method:body?'POST':'GET',headers:{host:'betclica-test.vercel.app',origin:env.PUBLIC_ORIGIN,'x-bancada-client':'web',cookie:'betclica='+cookie},...body?{body}:{}},{setHeader(){},writeHead(s){status=s;},end(text){value=JSON.parse(text);}});return {status,value};}
  const inFlight=call(slowApp,'/api/command',command);await atMutation;assert.equal((await call(normal,'/api/account/delete',{confirm:'ELIMINAR'})).status,200);release();assert.equal((await inFlight).status,401);
  const after=await a.read();assert.equal(after.bets.length,1);assert.equal(after.wallets[group.id].removed.cash,99000);assert(after.users.find(u=>u.id==='removed').deletedAt);assert.equal(await auth.session(token),null);
  const late=await auth.createSession('removed',false);assert.equal((await call(normal,'/api/bootstrap',null,late)).value.account,null);assert.equal((await call(normal,'/api/account/export',null,late)).status,401);
 }finally{release?.();await a.close();await b.close();}
});
