import test from 'node:test';import assert from 'node:assert/strict';
import {createApplication,initialState} from '../src/application.js';import {createSqliteStore} from '../src/storage.js';import {Auth} from '../src/auth.js';
const env={NODE_ENV:'test',PORT:'4394',PUBLIC_ORIGIN:'http://127.0.0.1:4394',AUTH_SECRET:'fixture-secret-which-is-not-for-production'};
test('history APIs require account and league membership and provide bounded older pages',async()=>{
 const store=await createSqliteStore(':memory:',initialState());const auth=new Auth(store.db,{secret:env.AUTH_SECRET});const token=await auth.createSession('u2',true);const app=await createApplication({env,store});
 async function call(path,cookie='betclica='+token){let status,result;await app.handler({method:'GET',url:path,headers:{host:'127.0.0.1:4394',cookie}},{setHeader(){},writeHead(s){status=s;},end(text){result=JSON.parse(text);}});return {status,result};}
 try{
  await store.mutate(s=>{s.messages=[];for(let i=0;i<120;i++)s.messages.push({id:'m'+i,group:'g1',user:'u1',text:'page '+i,reply:null,reactions:{},at:Date.now()});});
  assert.equal((await call('/api/messages?group=g1','')).status,401);
  const page=await call('/api/messages?group=g1');assert.equal(page.status,200);assert.equal(page.result.messages.length,50);assert.equal(page.result.messagePage.hasMore,true);
  const next=await call('/api/messages?group=g1&before='+page.result.messagePage.before);assert.equal(next.result.messages.length,50);assert(!next.result.messages.some(m=>page.result.messages.some(n=>m.id===n.id)));
  for(const route of ['/api/messages','/api/ledger','/api/activity?type=bets','/api/history?season=1']){const suffix=route.includes('?')?'&':'?';assert.equal((await call(route+suffix+'group=g2')).status,400);}
  assert.equal((await call('/api/activity?group=g1&type=invalid')).status,400);assert.equal((await call('/api/messages?group=g1&before=foreign')).status,400);
  await store.mutate(s=>{s.groups[0].history.push({season:1,name:'Archived',bets:[{id:'own',user:'u2'},{id:'private-peer',user:'u1'}],ledger:[{id:'own-ledger',user:'u2'},{id:'private-peer-ledger',user:'u1'}],challenges:[],pools:[],ranking:[]});});
  const archive=await call('/api/history?group=g1&season=1');assert.equal(archive.status,200);assert.deepEqual(archive.result.history.bets.map(row=>row.id),['own']);assert.deepEqual(archive.result.history.ledger.map(row=>row.id),['own-ledger']);
 }finally{await store.close();}
});
