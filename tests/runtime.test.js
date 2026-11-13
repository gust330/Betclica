import test from 'node:test';import assert from 'node:assert/strict';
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
