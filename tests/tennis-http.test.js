import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createSqliteStore,createPostgresStore} from '../src/storage.js';import {createApplication,initialState} from '../src/application.js';import {createGroup,joinGroup,startNextSeason} from '../src/leagues.js';import {settle} from '../src/engine.js';import {Auth} from '../src/auth.js';
import {normalizeKalshiEvent} from '../src/kalshi.js';import {nativeFixture,nativeFetch} from './helpers/kalshi.js';
const env={NODE_ENV:'test',PORT:'4398',PUBLIC_ORIGIN:'http://127.0.0.1:4398',AUTH_SECRET:'fixture-secret-not-for-production-123',KALSHI_TENNIS:'1',KALSHI_DAILY_BUDGET:'1000'};
const rules={name:'Tennis boundary',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0};
async function fixture(){
 const native=nativeFixture(),event=normalizeKalshiEvent(native.event,native.milestone,native.live,Date.now()),state=initialState(false);state.users.push(...['owner','friend'].map(id=>({id,name:id,initials:'TT',color:'lime'})));const group=createGroup(state,'owner',rules);joinGroup(state,'friend',group.invite);state.events.push(event,{id:'football',sport:'football',home:'Home',away:'Away',start:Date.now()+86400000,outcomes:{home:2,draw:3,away:4},updated:Date.now(),demo:false,result:null});
 const postgres=process.env.BETCLICA_TENNIS_POSTGRES==='1',url=process.env.TEST_DATABASE_URL;
 if(postgres&&(!url||!/^(localhost|127\.0\.0\.1)$/.test(new URL(url).hostname)||!new URL(url).pathname.endsWith('_test')))throw new Error('Use only a disposable local database ending in _test.');
 const store=postgres?await createPostgresStore(url,{migrate:true,initial:state}):await createSqliteStore(':memory:',state);
 if(postgres){for(const table of ['sessions','codes','auth_limits','oauth','jobs'])await store.db.query(`DELETE FROM ${table}`);await store.db.query('UPDATE app SET body=? WHERE id=1',[JSON.stringify(state)]);}
 const auth=new Auth(store.db,{secret:env.AUTH_SECRET}),tokens={};for(const id of ['owner','friend'])tokens[id]=await auth.createSession(id,false);const app=await createApplication({env,store});
 async function call(command,user='owner',handler=app.handler){let status,value;await handler({method:'POST',url:'/api/command',headers:{host:'127.0.0.1:4398',origin:env.PUBLIC_ORIGIN,'x-bancada-client':'web',cookie:'betclica='+tokens[user]},body:command},{setHeader(){},writeHead(s){status=s;},end(text){value=JSON.parse(text);}});return {status,value};}
 const command=(data={})=>({type:'bet',group:group.id,season:1,stake:1000,legs:[{event:event.id,outcome:'home',odds:event.outcomes.home}],...data,operation:{id:randomUUID(),createdAt:Date.now()}});
 return {native,event,store,app,group,call,command};
}
test('single and mixed accumulator preflight reserve once; an accepted retry survives outage and season rollover',async()=>{
 const f=await fixture(),original=global.fetch,mock=nativeFetch(f.native);global.fetch=mock.fetch;
 try{
  const c=f.command({legs:[{event:f.event.id,outcome:'home',odds:1.61},{event:'football',outcome:'home',odds:2}]});const first=await f.call(c);assert.equal(first.status,200,first.value.error);assert.equal(first.value.state.me.cash,99000);assert.equal(mock.calls.length,4);assert.equal(first.value.result.legs.length,2);
  global.fetch=()=>{throw new Error('Outage');};const replay=await f.call(c);assert.equal(replay.status,200);assert.equal(replay.value.result.id,first.value.result.id);assert.equal(replay.value.state.me.cash,99000);
  await f.store.mutate(s=>{settle(s,f.event.id,'home');settle(s,'football','home');s.groups[0].end=Date.now()-1;startNextSeason(s,'owner',f.group.id,rules);});const old=await f.call(c);assert.equal(old.status,200);assert.equal(old.value.state.group.season,2);assert.equal(old.value.state.me.cash,100000);
 }finally{global.fetch=original;await f.store.close();}
});
test('changed quote is committed outside money rollback; caller must explicitly review its new price',async()=>{
 const f=await fixture(),original=global.fetch;f.native.event.markets[0].yes_ask_dollars='0.5000';global.fetch=nativeFetch(f.native).fetch;
 try{
  const first=await f.call(f.command());assert.equal(first.status,409);assert.equal(first.value.reason,'odds_changed');assert.match(first.value.error,/odds mudaram/);let state=await f.store.read();assert.equal(state.bets.length,0);assert.equal(state.wallets[f.group.id].owner.cash,100000);assert.equal(state.events[0].outcomes.home,2);assert.equal(state.feed.usage.kalshi.used,4);
  const reviewed=await f.call(f.command({legs:[{event:f.event.id,outcome:'home',odds:2}]}));assert.equal(reviewed.status,200);assert.equal(reviewed.value.state.me.cash,99000);
 }finally{global.fetch=original;await f.store.close();}
});
test('started, illiquid, rule-changed and unavailable native preflights never debit or persist an operation',async()=>{
 for(const mutate of [f=>f.native.live.details.status='in_progress',f=>f.native.event.markets[0].yes_ask_size_fp='0.00',f=>f.native.event.markets[0].rules_primary+=' changed',null]){
  const f=await fixture(),original=global.fetch;mutate?.(f);global.fetch=!mutate?async()=>new Response('',{status:503}):nativeFetch(f.native).fetch;
  try{const r=await f.call(f.command());assert.equal(r.status,409,r.value.error);const state=await f.store.read();assert.equal(state.wallets[f.group.id].owner.cash,100000);assert.equal(state.bets.length,0);assert.equal((state.operations||[]).length,0);assert.equal(state.events[0].updated,0);}finally{global.fetch=original;await f.store.close();}
 }
});
test('all social entry modes require native preflight and settle virtual retirement winners/refunds consistently',async()=>{
 const f=await fixture(),original=global.fetch,mock=nativeFetch(f.native);global.fetch=mock.fetch;
 try{
  const challenge=await f.call(f.command({type:'challenge',event:f.event.id,outcome:'home'}));assert.equal(challenge.status,200,challenge.value.error);
  const accepted=await f.call(f.command({type:'accept',id:challenge.value.result.id}), 'friend');assert.equal(accepted.status,200,accepted.value.error);assert.equal(mock.calls.length,4,'Friends reuse a fresh shared observation');
  const pool=await f.call(f.command({type:'pool',title:'Tennis pot',format:'matchday',events:[f.event.id],entry:1000}));assert.equal(pool.status,200,pool.value.error);
  const entered=await f.call(f.command({type:'enter',id:pool.value.result.id,picks:[{event:f.event.id,outcome:'away'}]}));assert.equal(entered.status,200,entered.value.error);
  await f.store.mutate(s=>{s.events[0].preflightAt=0;});f.native.live.details.status='in_progress';const blocked=await f.call(f.command({type:'enter',id:pool.value.result.id,picks:[{event:f.event.id,outcome:'home'}]}),'friend');assert.equal(blocked.status,409);assert.equal((await f.store.read()).wallets[f.group.id].friend.cash,99000);
  await f.store.mutate(s=>settle(s,f.event.id,'home'));const s=await f.store.read();assert.equal(s.challenges[0].winner,'owner');assert.equal(s.pools[0].status,'settled');assert.equal(s.pools[0].payments.owner,1000,'No winning pool picks refunds entries');
 }finally{global.fetch=original;await f.store.close();}
});
test('concurrent same-operation retries share one preflight and debit once after retrying busy response',async()=>{
 const f=await fixture(),original=global.fetch;let release,entered;const gate=new Promise(r=>release=r),waiting=new Promise(r=>entered=r);const mock=nativeFetch(f.native,async(url,calls)=>{if(calls.length===1){entered();await gate;}});global.fetch=mock.fetch;
 try{
  const c=f.command(),first=f.call(c);await waiting;const busy=await f.call(c);assert.equal(busy.status,503);release();const accepted=await first;assert.equal(accepted.status,200);const replay=await f.call(c);assert.equal(replay.status,200);assert.equal(replay.value.result.id,accepted.value.result.id);assert.equal(mock.calls.length,4);const state=await f.store.read();assert.equal(state.bets.length,1);assert.equal(state.wallets[f.group.id].owner.cash,99000);
 }finally{release?.();global.fetch=original;await f.store.close();}
});
test('rollover during external preflight is fenced by locked season revalidation',async()=>{
 const f=await fixture(),original=global.fetch;let release,entered;const gate=new Promise(r=>release=r),waiting=new Promise(r=>entered=r);global.fetch=nativeFetch(f.native,async(url,calls)=>{if(calls.length===1){entered();await gate;}}).fetch;
 try{const request=f.call(f.command());await waiting;await f.store.mutate(s=>{s.groups[0].end=Date.now()-1;startNextSeason(s,'owner',f.group.id,rules);});release();const r=await request;assert.equal(r.status,409);assert.equal(r.value.reason,'season_changed');const state=await f.store.read();assert.equal(state.bets.length,0);assert.equal(state.wallets[f.group.id].owner.cash,100000);}finally{release?.();global.fetch=original;await f.store.close();}
});
test('disabled new-entry switch and stale observation never obstruct an already accepted replay',async()=>{
 const f=await fixture(),original=global.fetch;global.fetch=nativeFetch(f.native).fetch;
 try{
  const c=f.command(),first=await f.call(c);assert.equal(first.status,200);const disabled=await createApplication({env:{...env,KALSHI_TENNIS:'0'},store:f.store});
  global.fetch=()=>{throw new Error('No new provider calls permitted');};const replay=await f.call(c,'owner',disabled.handler);assert.equal(replay.status,200);assert.equal(replay.value.result.id,first.value.result.id);assert.equal((await f.call(f.command(),'owner',disabled.handler)).status,400);
  await f.store.mutate(s=>{s.events[0].preflightAt=Date.now()-31000;s.events[0].updated=Date.now();});const stale=await f.call(f.command());assert.equal(stale.status,409);assert.equal((await f.store.read()).wallets[f.group.id].owner.cash,99000);
 }finally{global.fetch=original;await f.store.close();}
});
test('removal during provider preflight revokes an authenticated request before any debit',async()=>{
 const f=await fixture(),original=global.fetch;let release,entered;const gate=new Promise(r=>release=r),waiting=new Promise(r=>entered=r);global.fetch=nativeFetch(f.native,async(url,calls)=>{if(calls.length===1){entered();await gate;}}).fetch;
 try{
  const request=f.call(f.command(),'friend');await waiting;const {removeAccount}=await import('../src/accounts.js');await f.store.mutate(s=>removeAccount(s,'friend','ELIMINAR'));release();const r=await request;assert.equal(r.status,401);const state=await f.store.read();assert.equal(state.bets.length,0);assert.equal(state.wallets[f.group.id].friend.cash,100000);
 }finally{release?.();global.fetch=original;await f.store.close();}
});
test('invalid, overdrawn and duplicated-leg commands are refused before consuming native quota',async()=>{
 const f=await fixture(),original=global.fetch;let calls=0;global.fetch=()=>{calls++;throw new Error('No HTTP expected');};
 try{for(const change of [{stake:100001},{stake:-1},{legs:Array.from({length:11},()=>({event:f.event.id,outcome:'home',odds:1.61}))}])assert.equal((await f.call(f.command(change))).status,400);assert.equal(calls,0);const state=await f.store.read();assert.equal(state.wallets[f.group.id].owner.cash,100000);assert.equal(state.feed.usage,undefined);}finally{global.fetch=original;await f.store.close();}
});
