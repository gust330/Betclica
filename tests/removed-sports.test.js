import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {createDemo,execute,settle,expireUnresolved,snapshot,pendingEvents} from '../src/engine.js';
import {upgradeState,createGroup} from '../src/leagues.js';
import {fetchBatch,normalizeFeed,mergeFeed} from '../src/feed.js';
import {createApplication} from '../src/application.js';
import {createSqliteStore} from '../src/storage.js';
import {Auth} from '../src/auth.js';

function legacyState(){
 const s=upgradeState(createDemo()),group=createGroup(s,'u1',{name:'Legacy tickets',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});
 group.members.push('u2');s.wallets[group.id].u2={cash:100000,grants:0,rescues:0};
 const event={id:'legacy-tennis',sport:'football',league:'Legacy',home:'Player A',away:'Player B',start:Date.now()+3600000,updated:Date.now(),outcomes:{home:2,away:2},demo:false,result:null};
 s.events.push(event);
 // Seed an accepted historical liability through the ordinary accounting engine,
 // then restore its removed sport/provider as persisted older installations do.
 const bet=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'home',odds:2}]});
 const challenge=execute(s,'u1',{type:'challenge',group:group.id,event:event.id,outcome:'home',stake:1000});
 const pool=execute(s,'u1',{type:'pool',group:group.id,title:'Legacy pool',format:'match',events:[event.id],entry:1000});
 execute(s,'u1',{type:'enter',group:group.id,id:pool.id,stake:1000,picks:[{event:event.id,outcome:'home'}]});
 Object.assign(event,{sport:'tennis',provider:'kalshi',preflightAt:Date.now()});
 return {s,group,event,bet,challenge,pool};
}

test('fresh demos and normalized feeds support only football and basketball',()=>{
 assert(createDemo().events.every(e=>['football','basketball'].includes(e.sport)));
 const {event}=legacyState();
 assert.throws(()=>normalizeFeed({coverage:['tennis'],events:[event],results:[]}),/Formato/);
 assert.throws(()=>normalizeFeed({coverage:['football'],events:[event],results:[]}),/cobertura/);
});

test('all entry modes reject stored tennis and unknown sports without changing wallets',()=>{
 const {s,group,event,challenge,pool}=legacyState(),before=structuredClone(s);
 const commands=[
  ['u1',{type:'bet',stake:1000,legs:[{event:event.id,outcome:'home',odds:2}]}],
  ['u1',{type:'challenge',event:event.id,outcome:'home',stake:1000}],
  ['u2',{type:'accept',id:challenge.id}],
  ['u1',{type:'pool',title:'New pool',format:'match',events:[event.id],entry:1000}],
  ['u2',{type:'enter',id:pool.id,stake:1000,picks:[{event:event.id,outcome:'away'}]}]
 ];
 for(const [user,command]of commands){assert.throws(()=>execute(s,user,{...command,group:group.id}),/desporto/);assert.deepEqual(s,before);}
 event.sport='cricket';assert.throws(()=>execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'home',odds:2}]}),/desporto/);
});

test('accepted legacy selections retain history and refund exactly once at their existing deadline',()=>{
 const {s,group,event,bet,challenge,pool}=legacyState(),deadline=event.settlementDeadline;
 expireUnresolved(s,deadline-1);assert.equal(bet.status,'pending');assert.equal(s.wallets[group.id].u1.cash,97000);
 assert(snapshot(s,'u1',group.id).events.some(e=>e.id===event.id));
 expireUnresolved(s,deadline);assert.equal(bet.status,'void');assert.equal(challenge.status,'void');assert.equal(pool.status,'void');assert.equal(s.wallets[group.id].u1.cash,100000);
 const ledger=structuredClone(s.ledger);expireUnresolved(s,deadline+1);assert.deepEqual(s.ledger,ledger);
});

test('mixed accepted tickets keep the football leg and void only the expired legacy selection',()=>{
 const {s,group,event}=legacyState(),football={...event,id:'current-football',sport:'football',provider:'propline',result:null};s.events.push(football);
 const bet={id:'legacy-mixed',group:group.id,user:'u2',stake:1000,legs:[{event:event.id,outcome:'home',odds:2},{event:football.id,outcome:'home',odds:2}],status:'pending',at:Date.now()};
 s.bets.push(bet);s.wallets[group.id].u2.cash-=1000;
 settle(s,football.id,'home');assert.equal(bet.status,'pending');expireUnresolved(s,event.settlementDeadline);assert.equal(bet.status,'won');assert.equal(bet.payout,2000);assert.equal(s.wallets[group.id].u2.cash,101000);
});

test('old enable flags and pending legacy results never trigger tennis requests',async t=>{
 const {s,event}=legacyState(),calls=[];
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response(JSON.stringify({coverage:['football'],events:[],results:[]}));});
 const batch=await fetchBatch({kalshi:true,kalshiBudget:5000,url:'https://fixture.invalid/feed',knownEvents:[event]}, {},pendingEvents(s));
 assert.deepEqual(calls,['https://fixture.invalid/feed']);assert.deepEqual(batch.coverage,['football']);
 assert.throws(()=>mergeFeed(s,{events:[{...event,sport:'football',provider:'propline'}],results:[],coverage:['football']}),/arquivado/);
});

test('HTTP ignores former tennis env settings, rejects stale-tab entries and keeps legacy refunds without source calls',async t=>{
 const {s,group,event}=legacyState(),store=await createSqliteStore(':memory:',s);let app;
 const server=http.createServer((req,res)=>app.handler(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port,secret='test-only-removed-sports-auth-secret-12345';
 app=await createApplication({store,env:{NODE_ENV:'test',PUBLIC_ORIGIN:base,AUTH_SECRET:secret,ALLOW_DEMO:'0',KALSHI_TENNIS:'1',KALSHI_DAILY_BUDGET:'5000'}});
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));await app.close();});
 const auth=new Auth(store.db,{secret}),token=await auth.createSession('u1',false),realFetch=globalThis.fetch,calls=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{if(String(url).startsWith(base))return realFetch(url,options);calls.push(String(url));throw new Error('Unexpected external request');});
 const call=async(path,body)=>{const response=await realFetch(base+path,{method:body?'POST':'GET',headers:{cookie:'betclica='+token,...body?{'Content-Type':'application/json',Origin:base,'X-Bancada-Client':'web'}:{}},body:body?JSON.stringify(body):undefined});return {status:response.status,body:await response.json()};};
 const bootstrap=await call('/api/bootstrap');assert.equal(bootstrap.body.config.feed,false);assert(!Object.hasOwn(bootstrap.body.config,'tennis'));
 assert.equal((await call('/api/state?group='+group.id)).status,200);
 const rejected=await call('/api/command',{type:'bet',group:group.id,season:group.season,stake:1000,legs:[{event:event.id,outcome:'home',odds:2}],operation:{id:randomUUID(),createdAt:Date.now()}});
 assert.equal(rejected.status,400);assert.match(rejected.body.error,/desporto/);assert.equal((await store.read()).wallets[group.id].u1.cash,97000);
 await call('/api/feed/sync',{});assert.deepEqual(calls,[]);
 await store.mutate(state=>{state.events.find(e=>e.id===event.id).settlementDeadline=Date.now()-1;});
 const refunded=await call('/api/state?group='+group.id);assert.equal(refunded.body.me.cash,100000);assert.equal(refunded.body.bets[0].status,'void');
 await call('/api/state?group='+group.id);assert.equal((await store.read()).wallets[group.id].u1.cash,100000);assert.deepEqual(calls,[]);
});
