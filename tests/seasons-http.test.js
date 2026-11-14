import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createSqliteStore} from '../src/storage.js';import {createApplication,initialState} from '../src/application.js';import {createGroup,startNextSeason} from '../src/leagues.js';import {settle} from '../src/engine.js';import {Auth} from '../src/auth.js';
const env={NODE_ENV:'test',PORT:'4397',PUBLIC_ORIGIN:'http://127.0.0.1:4397',AUTH_SECRET:'fixture-secret-not-for-production-123'};
const rules={name:'Season boundary',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0};
async function fixture(){
 const state=initialState(false);state.users.push({id:'owner',name:'Owner',initials:'OW',color:'lime'});const group=createGroup(state,'owner',rules);
 for(const id of ['future1','future2'])state.events.push({id,sport:'football',home:'Home',away:'Away',start:Date.now()+86400000,outcomes:{home:2,draw:3,away:4},updated:Date.now(),demo:false,result:null});
 const store=await createSqliteStore(':memory:',state),auth=new Auth(store.db,{secret:env.AUTH_SECRET}),token=await auth.createSession('owner',false),app=await createApplication({env,store});
 async function call(body,handler=app.handler){let status,value;await handler({method:'POST',url:'/api/command',headers:{host:'127.0.0.1:4397',origin:env.PUBLIC_ORIGIN,'x-bancada-client':'web',cookie:'betclica='+token},body},{setHeader(){},writeHead(s){status=s;},end(text){value=JSON.parse(text);}});return {status,value};}
 const command=(season=1,event='future1')=>({type:'bet',group:group.id,season,stake:1000,legs:[{event,outcome:'home',odds:2}],operation:{id:randomUUID(),createdAt:Date.now()}});
 const rollover=()=>store.mutate(s=>{s.groups[0].end=Date.now()-1;startNextSeason(s,'owner',group.id,rules);});
 return {store,app,group,call,command,rollover};
}
test('new commands require the displayed season and reject a mismatch without a wallet debit',async()=>{
 const f=await fixture();try{
  const missing=f.command();delete missing.season;assert.equal((await f.call(missing)).status,400);await f.rollover();const stale=await f.call(f.command(1));assert.equal(stale.status,409);assert.equal(stale.value.reason,'season_changed');assert.equal((await f.store.read()).wallets[f.group.id].owner.cash,100000);
  const current=await f.call(f.command(2));assert.equal(current.status,200);assert.equal(current.value.state.me.cash,99000);
 }finally{await f.store.close();}
});
test('an old-season request authorized before rollover cannot mutate the newly opened season',async()=>{
 const f=await fixture();let release;try{
  let entered;const waiting=new Promise(r=>entered=r),gate=new Promise(r=>release=r);const slow=await createApplication({env,store:{...f.store,async mutate(fn,lease){entered();await gate;return f.store.mutate(fn,lease);}}});
  const request=f.call(f.command(1),slow.handler);await waiting;await f.rollover();release();assert.equal((await request).status,409);const state=await f.store.read();assert.equal(state.bets.length,0);assert.equal(state.wallets[f.group.id].owner.cash,100000);
 }finally{release?.();await f.store.close();}
});
test('an already accepted old-season operation still replays after rollover without creating a new ticket',async()=>{
 const f=await fixture();try{
  const command=f.command(1),first=await f.call(command);assert.equal(first.status,200);await f.store.mutate(s=>settle(s,'future1','home'));await f.rollover();
  const replay=await f.call(command);assert.equal(replay.status,200);assert.equal(replay.value.result.id,first.value.result.id);assert.equal(replay.value.state.group.season,2);assert.equal(replay.value.state.me.cash,100000);assert.equal(replay.value.state.bets.length,0);
  assert.equal((await f.call(f.command(2,'future2'))).status,200);assert.equal((await f.store.read()).groups[0].history[0].bets.length,1);
 }finally{await f.store.close();}
});
