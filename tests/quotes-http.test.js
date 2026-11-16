import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {createApplication} from '../src/application.js';
import {createSqliteStore} from '../src/storage.js';
import {createDemo} from '../src/engine.js';
import {upgradeState,createGroup} from '../src/leagues.js';
import {Auth} from '../src/auth.js';

const league='soccer_epl',other='soccer_spain_la_liga';
const liveEvent=(sport=league)=>({id:'propline:'+sport+':match',provider:'propline',providerSport:sport,providerEventId:'match',sport:'football',league:sport,home:'Home',away:'Away',start:Date.now()+3600000,updated:Date.now()-3600000,outcomes:{home:2,draw:3.5,away:4},marketInfo:{},demo:false,result:null});
const source=(event,price=150)=>({id:'match',home_team:event.home,away_team:event.away,commence_time:new Date(event.start).toISOString(),bookmakers:[{key:'bovada',markets:[{key:'h2h',last_update:new Date(Date.now()).toISOString(),outcomes:[{name:'Home',price},{name:'Away',price:300},{name:'Draw',price:250}]}]}]});
async function fixture(t,env={},background=false){
 const s=upgradeState(createDemo());s.events=[liveEvent(),liveEvent(other)];s.feed.attempt=Date.now();
 const group=createGroup(s,'u1',{name:'Quote refresh',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});group.members.push('u2');s.wallets[group.id].u2={cash:100000,grants:0,rescues:0};
 const store=await createSqliteStore(':memory:',s);let app;
 const server=http.createServer((req,res)=>app.handler(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const settings={NODE_ENV:'test',PUBLIC_ORIGIN:base,AUTH_SECRET:'test-only-demand-refresh-secret-123456',SPORTS_PROVIDER:'propline',PROPLINE_API_KEY:'test-only',PROPLINE_BOOKMAKER:'bovada',PROPLINE_SPORTS:league+','+other,ALLOW_DEMO:'0',...env};
 const tasks=[];app=await createApplication({env:settings,store,...background?{defer:task=>tasks.push(task)}:{}});const auth=new Auth(store.db,{secret:settings.AUTH_SECRET});
 const tokens={};for(const user of ['u1','u2','u3'])tokens[user]=await auth.createSession(user,false);
 const realFetch=globalThis.fetch,calls=[];
 let respond=async url=>new Response(JSON.stringify(url.includes('/scores')?[]:[source(s.events.find(e=>url.includes('/'+e.providerSport+'/'))||s.events[0])]));
 t.mock.method(globalThis,'fetch',async(url,options)=>{url=String(url);if(url.startsWith(base))return realFetch(url,options);calls.push(url);return respond(url,options);});
 const call=async(path,body,user='u2',headers={})=>{const r=await realFetch(base+path,{method:body?'POST':'GET',headers:{cookie:tokens[user]?'betclica='+tokens[user]:'',...body?{'Content-Type':'application/json',Origin:base,'X-Bancada-Client':'web'}:{},...headers},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json()};};
 t.after(async()=>{await Promise.allSettled(tasks);await new Promise(resolve=>server.close(resolve));await app.close();});
 return {s,store,app,group,call,calls,tasks,setRespond:fn=>respond=fn,event:s.events[0],other:s.events[1]};
}

test('a member refreshes one configured league despite global cooldown and places its actual new price',async t=>{
 const f=await fixture(t),attempt=f.s.feed.attempt;
 const r=await f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id});assert.equal(r.status,200);assert.equal(r.body.refresh.status,'updated');assert.equal(r.body.state.events.find(e=>e.id===f.event.id).outcomes.home,2.5);
 assert(f.calls.every(u=>u.includes('/'+league+'/')));assert.equal((await f.store.read()).feed.attempt,attempt,'Focused reads do not postpone global result refresh');assert(!JSON.stringify(r.body).includes('test-only'));
 const command={type:'bet',group:f.group.id,season:1,stake:1000,legs:[{event:f.event.id,outcome:'home',odds:2.5}],operation:{id:randomUUID(),createdAt:Date.now()}};
 const placed=await f.call('/api/command',command);assert.equal(placed.status,200);assert.equal(placed.body.result.legs[0].odds,2.5);assert.equal(placed.body.state.me.cash,99000);
});

test('same-league cooldown is shared across members; another league can use the same remaining window',async t=>{
 const f=await fixture(t);await f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id});const before=f.calls.length;
 const cached=await f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id},'u1');assert.equal(cached.body.refresh.status,'cooldown');assert(cached.body.refresh.retryAt>Date.now());assert.equal(f.calls.length,before);
 const next=await f.call('/api/feed/quotes',{event:f.other.id,group:f.group.id});assert.equal(next.body.refresh.status,'updated');assert(f.calls.slice(before).every(u=>u.includes('/'+other+'/')));
});

test('anonymous, wrong-origin, outsider, demo and invalid-event reads spend no provider quota',async t=>{
 const f=await fixture(t),request={event:f.event.id,group:f.group.id};
 assert.equal((await f.call('/api/feed/quotes',request,'none')).status,401);
 assert.equal((await f.call('/api/feed/quotes',request,'u2',{Origin:'https://untrusted.example'})).status,403);
 assert.equal((await f.call('/api/feed/quotes',request,'u3')).status,400);
 for(const event of ['unknown','e1'])assert.equal((await f.call('/api/feed/quotes',{...request,event})).status,400);
 await f.store.mutate(s=>{s.events[0].result='home';});assert.equal((await f.call('/api/feed/quotes',request)).status,400);assert.equal(f.calls.length,0);
});

test('exhausted pacing blocks focus without resetting its allowance or changing an existing stale quote',async t=>{
 const f=await fixture(t);await f.store.mutate(s=>{s.feed.usage={propline:{day:new Date().toISOString().slice(0,10),used:5,oddsUsed:5,verified:[league],discoveryWindow:{window:Math.floor(Date.now()/720000),limit:5}}};});
 for(let i=0;i<3;i++){const r=await f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id});assert.equal(r.body.refresh.status,'budget');assert.equal(r.body.state.events[0].updated,f.event.updated);}
 assert.equal(f.calls.length,0);assert.equal((await f.store.read()).feed.usage.propline.used,5);
});

test('provider failure leaves source timestamps stale and throttles repeated failed reads',async t=>{
 const f=await fixture(t);await f.store.mutate(s=>{s.feed.usage={propline:{day:new Date().toISOString().slice(0,10),used:0,oddsUsed:0,verified:[league]}};});
 f.setRespond(async()=>new Response('{}',{status:500}));const request={event:f.event.id,group:f.group.id};
 assert.equal((await f.call('/api/feed/quotes',request)).status,503);const r=await f.call('/api/feed/quotes',request);assert.equal(r.body.refresh.status,'cooldown');assert.equal(f.calls.length,1);assert.equal(r.body.state.events[0].updated,f.event.updated);
});

test('concurrent members share the feed lease and a slow read cannot double-spend quota',async t=>{
 const f=await fixture(t);await f.store.mutate(s=>{s.feed.usage={propline:{day:new Date().toISOString().slice(0,10),used:0,oddsUsed:0,verified:[league]}};});
 let release,started;const gate=new Promise(resolve=>release=resolve),ready=new Promise(resolve=>started=resolve);
 f.setRespond(async()=>{started();await gate;return new Response(JSON.stringify([source(f.event)]));});
 const first=f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id});await ready;
 const second=await f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id},'u1');assert.equal(second.body.refresh.status,'busy');assert.equal(f.calls.length,1);release();assert.equal((await first).body.refresh.status,'updated');assert.equal(f.calls.length,1);
});

test('the Europe profile enables focus without querying unrelated competitions or tournaments',async t=>{
 const f=await fixture(t,{PROPLINE_SPORTS:'europe'});const r=await f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id});assert.equal(r.status,200);assert.equal(r.body.refresh.status,'updated');assert(r.body.state.config.quoteRefresh);assert(f.calls.every(url=>url.includes('/'+league+'/')));
});

test('withdrawn fixtures close only the focused league and cannot accept a stale virtual stake',async t=>{
 const f=await fixture(t);f.setRespond(async()=>new Response('[]'));
 const r=await f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id});assert.equal(r.status,200);assert.equal(r.body.state.events.find(e=>e.id===f.event.id).updated,0);assert.equal(r.body.state.events.find(e=>e.id===f.other.id).updated,f.other.updated);
 const command={type:'bet',group:f.group.id,season:1,stake:1000,legs:[{event:f.event.id,outcome:'home',odds:2}],operation:{id:randomUUID(),createdAt:Date.now()}};assert.equal((await f.call('/api/command',command)).status,400);assert.equal((await f.store.read()).wallets[f.group.id].u2.cash,100000);
});

test('queued refresh publishes validated main prices before optional reads finish; passive polling spends no quota',async t=>{
 const f=await fixture(t,{EXTENDED_MARKETS:'1'},true);await f.store.mutate(s=>{s.feed.attempt=0;s.feed.usage={propline:{day:new Date().toISOString().slice(0,10),used:0,oddsUsed:0,verified:[league]}};});
 assert.equal((await f.call('/api/state?group='+f.group.id+'&passive=1')).status,200);assert.equal(f.calls.length,0);
 let release,started;const gate=new Promise(resolve=>release=resolve),ready=new Promise(resolve=>started=resolve);
 f.setRespond(async url=>{
  if(url.endsWith('/ids')){started();await gate;return new Response('[]');}
  if(url.includes('site.api.espn.com'))return new Response('{}');
  const row=source(f.event);row.home_team_id='espn.soccer:1';row.away_team_id='espn.soccer:2';row.bookmakers[0].markets.push({key:'anytime_goal_scorer',last_update:new Date().toISOString(),outcomes:[{name:'Player',player_id:'espn:100',price:130}]});return new Response(JSON.stringify([row]));
 });
 try{
  const queued=await f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id,follow:1});assert.equal(queued.status,200);assert.equal(queued.body.refresh.status,'busy');assert(queued.body.refresh.requestId);await ready;
  const before=f.calls.length,view=await f.call('/api/state?group='+f.group.id+'&passive=1');assert.equal(view.body.events[0].outcomes.home,2.5);assert.equal(view.body.feed.refresh.finishedAt,null);assert.equal(view.body.feed.refresh.requestId,queued.body.refresh.requestId);assert.equal(f.calls.length,before);
  const command={type:'bet',group:f.group.id,season:1,stake:1000,legs:[{event:f.event.id,outcome:'home',odds:2.5}],operation:{id:randomUUID(),createdAt:Date.now()}};assert.equal((await f.call('/api/command',command)).status,200);
 }finally{release();await Promise.allSettled(f.tasks);}
 assert((await f.store.read()).feed.refresh.finishedAt);assert.equal((await f.store.read()).wallets[f.group.id].u2.cash,99000);
});

test('queued cooldown reports a completed outcome instead of leaving a busy job forever',async t=>{
 const f=await fixture(t,{},true);await f.store.mutate(s=>{s.feed.usage={propline:{day:new Date().toISOString().slice(0,10),used:0,oddsUsed:0,quoteAt:{[league]:Date.now()}}};});
 const queued=await f.call('/api/feed/quotes',{event:f.event.id,group:f.group.id,follow:1});await Promise.allSettled(f.tasks);
 const view=await f.call('/api/state?group='+f.group.id+'&passive=1');assert.equal(view.body.feed.refresh.requestId,queued.body.refresh.requestId);assert.equal(view.body.feed.refresh.outcome.status,'cooldown');assert(view.body.feed.refresh.finishedAt);assert.equal(f.calls.length,0);
});
