import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {createApplication,initialState} from '../src/application.js';import {createSqliteStore} from '../src/storage.js';
const env={VERCEL:'1',VERCEL_URL:'betclica-test.vercel.app',AUTH_SECRET:'test-only-secret-with-enough-entropy',CRON_SECRET:'test-only-cron-secret'};
export async function request(handler,path,{method='GET',headers={},body}={}){
 let status,result;const responseHeaders={};
 await handler({url:path,method,headers:{host:env.VERCEL_URL,...headers},body},{setHeader:(k,v)=>{responseHeaders[k]=v;},writeHead:(s,h)=>{status=s;Object.assign(responseHeaders,h);},end:data=>{result=data?JSON.parse(data):null;}});
 return {status,result,headers:responseHeaders};
}
test('cloud refuses ephemeral SQLite and missing stable secrets',async()=>{
 await assert.rejects(()=>createApplication({env}),/DATABASE_URL/);
 await assert.rejects(()=>createApplication({env:{...env,AUTH_SECRET:''}}),/AUTH_SECRET/);
});
test('cloud runtime: protected cron, parsed bodies, secure cookies, origins and fresh state',async()=>{
 const store=await createSqliteStore(':memory:',initialState(false));const app=await createApplication({env,store});
 try{
  assert.equal((await request(app.handler,'/healthz')).status,200);
  assert.equal((await request(app.handler,'/api/cron')).status,401);
  assert.equal((await request(app.handler,'/api/cron',{headers:{authorization:'Bearer wrong'}})).status,401);
  assert.equal((await request(app.handler,'/api/cron',{headers:{authorization:'Bearer '+env.CRON_SECRET}})).result.configured,false);
  assert.equal((await request(app.handler,'/api/bootstrap',{headers:{host:'attacker.example'}})).status,403);
  assert.equal((await request(app.handler,'/api/auth/demo',{method:'POST',body:{},headers:{origin:'https://attacker.example','x-bancada-client':'web'}})).status,403);
  const headers={origin:'https://'+env.VERCEL_URL,'x-bancada-client':'web'};
  assert.equal((await request(app.handler,'/api/auth/demo',{method:'POST',body:{},headers})).status,400);
  await store.mutate(s=>s.users.push({id:'real',email:'friend@example.com',name:'Friend',initials:'FR',color:'lime'}));
  const {Auth}=await import('../src/auth.js');const auth=new Auth(store.db,{secret:env.AUTH_SECRET});const token=await auth.createSession('real',false);
  const profile=await request(app.handler,'/api/account',{method:'POST',body:{name:'New name',color:'blue'},headers:{...headers,cookie:'betclica='+token}});assert.equal(profile.status,200);
  const cold=await createApplication({env,store});assert.equal((await request(cold.handler,'/api/bootstrap',{headers:{cookie:'betclica='+token}})).result.account.name,'New name');
 }finally{await store.close();}
});
test('cloud state responds while provider refresh continues in a tracked background task',async t=>{
 const state=initialState();state.groups.find(g=>g.id==='g1').demo=false;
 const store=await createSqliteStore(':memory:',state);const tasks=[];let release;
 const gate=new Promise(resolve=>{release=resolve;});t.mock.method(globalThis,'fetch',async()=>{await gate;return new Response(JSON.stringify({coverage:['football'],events:[],results:[]}));});
 const app=await createApplication({env:{...env,SPORTS_FEED_URL:'https://feed.invalid'},store,defer:task=>tasks.push(task)});
 const {Auth}=await import('../src/auth.js');const token=await new Auth(store.db,{secret:env.AUTH_SECRET}).createSession('u1',false);
 try{
  const response=await request(app.handler,'/api/state?group=g1',{headers:{cookie:'betclica='+token}});assert.equal(response.status,200);assert.equal(tasks.length,1);
 }finally{release();await Promise.all(tasks);await store.close();}
});
const operation=()=>({id:randomUUID(),createdAt:Date.now()});
async function commandFixture(){
 const state=initialState();for(const g of state.groups)g.demo=false;for(const e of state.events)e.demo=false;
 const store=await createSqliteStore(':memory:',state),app=await createApplication({env,store});
 const {Auth}=await import('../src/auth.js'),auth=new Auth(store.db,{secret:env.AUTH_SECRET});
 const headers={origin:'https://'+env.VERCEL_URL,'x-bancada-client':'web',cookie:'betclica='+await auth.createSession('u1',false)};
 return {app,store,auth,headers,bet:{type:'bet',season:1,group:'g1',stake:1000,legs:[{event:'e1',outcome:'home',odds:2.35}],operation:operation()},call:(body,handler=app.handler,extra={})=>request(handler,'/api/command',{method:'POST',headers:{...headers,...extra},body})};
}
test('concurrent command retries and cold instances debit once and replay the original result with current state',async()=>{
 const f=await commandFixture();try{
  const cold=await createApplication({env,store:f.store});const [a,b]=await Promise.all([f.call(f.bet),f.call(f.bet,cold.handler)]);
  assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(a.result.result.id,b.result.result.id);
  assert.equal((await f.store.read()).bets.length,1);assert.equal(a.result.state.me.cash,99000);
  const {settle}=await import('../src/engine.js');await f.store.mutate(s=>settle(s,'e1','home'));
  const replay=await f.call({...f.bet,legs:f.bet.legs.map(l=>({odds:l.odds,outcome:l.outcome,event:l.event}))},cold.handler);
  assert.equal(replay.status,200);assert.equal(replay.result.result.status,'pending');assert.equal(replay.result.state.bets[0].status,'won');assert.equal(replay.result.state.me.cash,101350);
 }finally{await f.store.close();}
});
test('operation IDs bind the actor and full command while failed validation leaves them reusable',async()=>{
 const f=await commandFixture();try{
  assert.equal((await f.call(f.bet)).status,200);
  const conflict=await f.call({...f.bet,stake:2000});assert.equal(conflict.status,409);assert.equal(conflict.result.reason,'operation_conflict');
  assert.equal((await f.call({...f.bet,group:'g2'})).status,409);
  const second='betclica='+await f.auth.createSession('u2',false);assert.equal((await f.call(f.bet,undefined,{cookie:second})).status,200);
  const invalid={...f.bet,operation:operation(),stake:200000};assert.equal((await f.call(invalid)).status,400);
  await f.store.mutate(s=>{s.wallets.g1.u1.cash=200000;});assert.equal((await f.call(invalid)).status,200);
 }finally{await f.store.close();}
});
test('commands reject missing, invalid, expired and future operation envelopes before changing money',async()=>{
 const f=await commandFixture();try{
  for(const value of [undefined,null,{id:'invalid',createdAt:Date.now()},{id:randomUUID(),createdAt:'now'},{id:randomUUID(),createdAt:Date.now()+61000},{id:randomUUID(),createdAt:Date.now()-86400001}]){
   const r=await f.call({...f.bet,operation:value});assert([400,409].includes(r.status));assert(r.result.reason.startsWith('operation_'));
  }
  assert.equal((await f.store.read()).wallets.g1.u1.cash,100000);assert.equal((await f.store.read()).bets.length,0);
 }finally{await f.store.close();}
});
test('retention limits preserve active retries and release space only when their replay window expires',async t=>{
 const f=await commandFixture();let now=Date.now();t.mock.method(Date,'now',()=>now);
 const {executeOnce}=await import('../src/operations.js'),{execute}=await import('../src/engine.js');
 const first={type:'message',season:1,group:'g1',text:'Saved 0',operation:operation()};
 try{
  await f.store.mutate(s=>{for(let i=0;i<1000;i++){const c=i===0?first:{...first,text:'Saved '+i,operation:operation()};executeOnce(s,'u1',c,()=>execute(s,'u1',c));}});
  const limited=await f.call(f.bet);assert.equal(limited.status,429);assert.equal(limited.result.reason,'operation_limit');assert.equal(limited.result.retryable,true);
  assert.equal((await f.call(first)).status,200);assert.equal((await f.store.read()).messages.filter(m=>m.text==='Saved 0').length,1);
  now+=86400001;assert.equal((await f.call(first)).result.reason,'operation_expired');
  assert.equal((await f.call({...first,operation:operation()})).status,200);assert.equal((await f.store.read()).operations.length,1);
 }finally{await f.store.close();}
});
test('maintenance and cloud feed jobs clear expired authentication limits without weakening active limits',async()=>{
 const f=await commandFixture();try{
  await f.auth.rate('active',1,3600000);await f.auth.db.query('INSERT INTO auth_limits(key,count,reset) VALUES(?,?,?)',['expired',1,0]);
  await f.app.maintenance();assert.equal((await f.auth.db.query('SELECT * FROM auth_limits WHERE key=?',['expired'])).rowCount,0);await assert.rejects(()=>f.auth.rate('active',1,3600000));
  await f.auth.db.query('INSERT INTO auth_limits(key,count,reset) VALUES(?,?,?)',['expired',1,0]);await f.app.syncFeed();assert.equal((await f.auth.db.query('SELECT * FROM auth_limits WHERE key=?',['expired'])).rowCount,0);await assert.rejects(()=>f.auth.rate('active',1,3600000));
 }finally{await f.store.close();}
});
test('trusted deployment forms work while Google starts only on the canonical host and previews stay isolated',async()=>{
 const store=await createSqliteStore(':memory:',initialState(false));
 const deploy='deploy-abc.vercel.app',canonical='betclica.vercel.app';
 const productionEnv={...env,VERCEL_URL:deploy,VERCEL_PROJECT_PRODUCTION_URL:canonical,GOOGLE_CLIENT_ID:'fixture-client',GOOGLE_CLIENT_SECRET:'fixture-secret'};
 const app=await createApplication({env:productionEnv,store});try{
  const headers={host:deploy,origin:'https://'+deploy,'x-bancada-client':'web'};
  assert.equal((await request(app.handler,'/api/auth/logout',{method:'POST',headers,body:{}})).status,200);
  assert.equal((await request(app.handler,'/api/auth/logout',{method:'POST',headers:{...headers,host:canonical},body:{}})).status,403);
  const redirectOnly=await createApplication({env:productionEnv,store:{...store,read:async()=>{throw new Error('State read before canonical redirect');}}});
  for(const path of ['/?invite=fixture','/auth/google','/auth/google/callback?state=fixture&code=fixture']){
   const r=await request(redirectOnly.handler,path,{headers});assert.equal(r.status,302);assert.equal(r.headers.Location,'https://'+canonical+path);assert.equal(r.headers['Set-Cookie'],undefined);
  }
  assert.equal((await store.db.query('SELECT count(*) AS count FROM oauth')).rows[0].count,0);
  const oauth=await request(app.handler,'/auth/google',{headers:{host:canonical}});assert.equal(oauth.status,302);assert(oauth.headers['Set-Cookie'].startsWith('google_state='));assert.equal(new URL(oauth.headers.Location).searchParams.get('redirect_uri'),'https://'+canonical+'/auth/google/callback');
  const preview=await createApplication({env:{...productionEnv,VERCEL_ENV:'preview'},store});const start=await request(preview.handler,'/auth/google',{headers});assert.equal(new URL(start.headers.Location).hostname,'accounts.google.com');assert.equal(new URL(start.headers.Location).searchParams.get('redirect_uri'),'https://'+deploy+'/auth/google/callback');
  assert.equal((await request(preview.handler,'/api/auth/logout',{method:'POST',headers:{...headers,origin:'https://'+canonical},body:{}})).status,403);
 }finally{await store.close();}
});
