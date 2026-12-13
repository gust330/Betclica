import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {randomUUID} from 'node:crypto';
import {createApplication} from '../src/application.js';import {createSqliteStore} from '../src/storage.js';import {createDemo} from '../src/engine.js';import {upgradeState,createGroup} from '../src/leagues.js';import {Auth} from '../src/auth.js';import {verifyCasinoRound} from '../public/casino-verify.js';
import {crashTime} from '../public/crash-rules.js';
async function fixture(t){
 const s=upgradeState(createDemo()),group=createGroup(s,'u1',{name:'Casino HTTP',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});group.members.push('u2');s.wallets[group.id].u2={cash:100000,grants:0,rescues:0};
 const store=await createSqliteStore(':memory:',s);let app;const server=http.createServer((req,res)=>app.handler(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port,secret='test-only-casino-http-secret-123456789';
 app=await createApplication({store,env:{NODE_ENV:'test',PUBLIC_ORIGIN:base,AUTH_SECRET:secret,ALLOW_DEMO:'0'}});const auth=new Auth(store.db,{secret}),tokens={};for(const u of ['u1','u2','u3'])tokens[u]=await auth.createSession(u,false);
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));await app.close();});
 const call=async(path,body,user='u1',origin=base)=>{const r=await fetch(base+path,{method:body?'POST':'GET',headers:{cookie:tokens[user]?'betclica='+tokens[user]:'',...body?{'Content-Type':'application/json','X-Bancada-Client':'web',Origin:origin}:{}},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json()};};
 const command=(c,user='u1')=>call('/api/command',{group:group.id,season:1,...c,operation:c.operation||{id:randomUUID(),createdAt:Date.now()}},user);
 const prepare=async()=>{const r=await command({type:'casinoPrepare'});assert.equal(r.status,200);return r.body.result;};
 const play=round=>({type:'casinoPlay',game:'coin',settings:{side:'heads'},stake:1000,round:round.id,commitment:round.commitment,clientSeed:'ab'.repeat(32)});
 return {store,group,call,command,prepare,play,base,token:tokens.u1};
}
test('authenticated casino shares wallet/rank and does not expose future or another player seeds',async t=>{
 const f=await fixture(t),round=await f.prepare();assert(!Object.hasOwn(round,'serverSeed'));
 const played=await f.command(f.play(round));assert.equal(played.status,200);const record=played.body.result;assert(await verifyCasinoRound(record,round.commitment,f.play(round)));assert.equal(played.body.state.me.cash,99000+record.payout);assert.equal(played.body.state.me.byMode.casino,record.payout-1000);
 const raw=(await f.store.read()).casinoRounds.find(r=>r.status==='prepared').serverSeed;assert(!JSON.stringify(played.body).includes(raw));
 const other=await f.call('/api/state?group='+f.group.id+'&passive=1',undefined,'u2');assert.equal(other.status,200);assert.equal(other.body.casino.rounds.length,0);assert.equal(other.body.casino.active,null);assert(!JSON.stringify(other.body).includes(record.serverSeed));
 assert.equal(other.body.ranking.find(row=>row.id==='u1').profit,record.payout-record.stake);
 const exported=await f.call('/api/account/export');assert.equal(exported.body.groups.find(g=>g.id===f.group.id).casinoRounds.filter(r=>r.status==='settled').length,1);assert(!JSON.stringify(exported.body).includes(raw));
 const receipt=await f.call('/api/casino/round?group='+f.group.id+'&id='+record.id);assert.equal(receipt.status,200);assert(await verifyCasinoRound(receipt.body.round));
 assert.equal((await f.call('/api/casino/round?group='+f.group.id+'&id='+record.id,undefined,'u2')).status,404);
 assert.equal((await f.call('/api/casino/round?group='+f.group.id+'&id='+record.id,undefined,'u3')).status,400);
 assert.equal((await f.call('/api/casino/round?group='+f.group.id+'&id='+record.id,undefined,'none')).status,401);
});
test('live Crash HTTP reserves once, hides its point, resumes on another read and races cashout safely',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});const f=await fixture(t),prepared=await f.prepare();
 const start={...f.play(prepared),type:'casinoCrashStart',rulesVersion:3,game:'crash',settings:{auto:0},operation:{id:randomUUID(),createdAt:Date.now()}};
 const [a,b]=await Promise.all([f.command(start),f.command(start)]);assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(a.body.state.me.cash,99000);assert.equal(a.body.state.me.reserved,1000);assert.equal(a.body.state.me.profit,0);
 for(const key of ['serverSeed','outcome','payout','num'])assert(!(key in a.body.result));
 const resume=await f.call('/api/casino/round?live=1&group='+f.group.id+'&id='+prepared.id);assert.equal(resume.body.round.status,'running');assert(!resume.body.state);
 assert.equal((await f.call('/api/casino/round?group='+f.group.id+'&id='+prepared.id,undefined,'u2')).status,404);
 const cashout={type:'casinoCrashCashout',round:prepared.id,multiplier:10000,decisionAt:0};
 assert.equal((await f.command(cashout)).status,400);t.mock.timers.setTime(crashTime(a.body.result.startedAt,50,3));
 const responses=await Promise.all([f.command(cashout),f.command(cashout)]);assert(responses.every(r=>r.status===200));assert.equal(responses[0].body.result.cashout,50);assert.equal(responses[0].body.state.me.cash,99500);assert(await verifyCasinoRound(responses[0].body.result,prepared.commitment,start));
 const peer=await f.call('/api/state?group='+f.group.id+'&passive=1',undefined,'u2');
 assert.equal(peer.status,200);assert.deepEqual(peer.body.ranking.map(row=>[row.id,row.profit]),[['u2',0],['u1',-500]]);
 assert.equal(peer.body.ranking[1].byMode.casino,-500);assert.equal(peer.body.me.cash,100000);
 const raw=await f.store.read();assert.equal(raw.ledger.filter(l=>l.kind==='casino-stake').length,1);assert.equal(raw.ledger.filter(l=>l.kind==='casino-payout').length,1);
});
test('a complete pre-crash request keeps its server arrival time across a delayed wallet lock',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});
 const f=await fixture(t),prepared=await f.prepare();
 const started=await f.command({...f.play(prepared),type:'casinoCrashStart',game:'crash',settings:{auto:0},rulesVersion:3});
 assert.equal(started.status,200);
 const round=(await f.store.read()).casinoRounds.find(r=>r.id===prepared.id);
 const point=Math.min(round.outcome.point,10000),arrival=crashTime(round.startedAt,point)-1;
 t.mock.timers.setTime(arrival);
 const mutate=f.store.mutate.bind(f.store);
 t.mock.method(f.store,'mutate',async(...args)=>{t.mock.timers.setTime(arrival+600);return mutate(...args);});
 const cmd={type:'casinoCrashCashout',round:round.id,operation:{id:randomUUID(),createdAt:arrival},decisionAt:0};
 const accepted=await f.command(cmd);
 assert.equal(accepted.status,200);assert.equal(accepted.body.result.reason,'manual');
 assert.equal(accepted.body.result.decisionAt,arrival);
 // At high multipliers two consecutive hundredths can fall in the same millisecond.
 // The last reachable value before the deadline may therefore be below point - 1.
 const {cashout}=accepted.body.result;
 assert(Number.isInteger(cashout)&&cashout<point);
 assert(crashTime(round.startedAt,cashout,round.version)<=arrival);
 assert(crashTime(round.startedAt,cashout+1,round.version)>arrival);
 assert(await verifyCasinoRound(accepted.body.result));
 const replay=await f.command(cmd);assert.deepEqual(replay.body.result,accepted.body.result);
 assert.equal(replay.body.state.me.cash,accepted.body.state.me.cash);
});
test('opening a request before the crash cannot reserve an early cashout for an unfinished body',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});
 const f=await fixture(t),prepared=await f.prepare();
 await f.command({...f.play(prepared),type:'casinoCrashStart',game:'crash',settings:{auto:0},rulesVersion:3});
 const round=(await f.store.read()).casinoRounds.find(r=>r.id===prepared.id);
 const due=crashTime(round.startedAt,Math.min(round.outcome.point,10000));
 t.mock.timers.setTime(due-1);
 const gated=Promise.withResolvers(),query=f.store.db.query.bind(f.store.db);
 t.mock.method(f.store.db,'query',async(...args)=>{
  const result=await query(...args);gated.resolve();return result;
 });
 const cmd={type:'casinoCrashCashout',group:f.group.id,round:round.id,season:1,decisionAt:due-1,operation:{id:randomUUID(),createdAt:due-1}};
 const req=http.request(f.base+'/api/command',{method:'POST',headers:{origin:f.base,cookie:'betclica='+f.token,'x-bancada-client':'web','content-type':'application/json'}});
 const response=new Promise((resolve,reject)=>{
  req.on('error',reject);req.on('response',async res=>{try{let raw='';for await(const chunk of res)raw+=chunk;resolve(JSON.parse(raw));}catch(error){reject(error);}});
 });
 req.write(JSON.stringify(cmd).slice(0,-1));
 await gated.promise;t.mock.timers.setTime(due);req.end('}');
 const {result}=await response;
 assert.equal(result.decisionAt,due);
 assert.equal(result.reason,round.outcome.point>10000?'auto':'crash');
 assert(await verifyCasinoRound(result));
});
test('a passive receipt read settles a disconnected Crash at its recorded due time, once',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});const f=await fixture(t),prepared=await f.prepare(),command={...f.play(prepared),type:'casinoCrashStart',rulesVersion:3,game:'crash',settings:{auto:125}};
 const started=await f.command(command);assert.equal(started.status,200);const raw=(await f.store.read()).casinoRounds.find(r=>r.id===prepared.id),target=Math.min(125,raw.outcome.point);
 t.mock.timers.setTime(crashTime(raw.startedAt,target)+1);
 const settled=await f.call('/api/casino/round?group='+f.group.id+'&id='+prepared.id);assert.equal(settled.body.round.status,'settled');assert(await verifyCasinoRound(settled.body.round,prepared.commitment,command));
 const balance=settled.body.state.me.cash;const again=await f.call('/api/state?group='+f.group.id+'&passive=1');assert.equal(again.body.me.cash,balance);assert.equal(again.body.me.reserved,0);
});
test('same-operation replay and competing commands on one round reserve only once',async t=>{
 const f=await fixture(t),round=await f.prepare(),c={...f.play(round),operation:{id:randomUUID(),createdAt:Date.now()}};
 const responses=await Promise.all([f.command(c),f.command(c)]);assert(responses.every(r=>r.status===200));assert.equal(responses[0].body.result.id,responses[1].body.result.id);
 let s=await f.store.read();assert.equal(s.casinoRounds.filter(r=>r.status==='settled').length,1);assert.equal(s.ledger.filter(r=>r.kind==='casino-stake').length,1);
 const next=await f.prepare(),race=await Promise.all([f.command(f.play(next)),f.command(f.play(next))]);assert.deepEqual(race.map(r=>r.status).sort(),[200,400]);s=await f.store.read();assert.equal(s.casinoRounds.filter(r=>r.status==='settled').length,2);assert.equal(s.ledger.filter(r=>r.kind==='casino-stake').length,2);
});
test('permission, origin, group, stake and season boundaries fail without debit',async t=>{
 const f=await fixture(t),round=await f.prepare(),c=f.play(round);
 assert.equal((await f.call('/api/command',{type:'casinoPrepare',group:f.group.id,season:1},'none')).status,401);
 assert.equal((await f.call('/api/command',{...c,group:f.group.id},'u1','https://untrusted.invalid')).status,403);
 assert.equal((await f.command(c,'u3')).status,400);assert.equal((await f.command(c,'u2')).status,400);
 for(const change of [{stake:0},{stake:100001},{commitment:'0'.repeat(64)},{clientSeed:'guess'},{settings:{rig:true}}])assert.equal((await f.command({...c,...change})).status,400);
 assert.equal((await f.store.read()).wallets[f.group.id].u1.cash,100000);
 await f.store.mutate(s=>{s.groups.find(g=>g.id===f.group.id).end=Date.now()-1;});assert.equal((await f.command(c)).status,400);assert.equal((await f.command({type:'casinoPrepare'})).status,400);
});
test('accepted casino replay survives rollover without debiting the new season and archived proofs stay private',async t=>{
 const f=await fixture(t),round=await f.prepare(),c={...f.play(round),operation:{id:randomUUID(),createdAt:Date.now()}},played=await f.command(c);assert.equal(played.status,200);
 await f.store.mutate(s=>{s.groups.find(g=>g.id===f.group.id).end=Date.now()-1;});
 const next=await f.call('/api/groups/season',{group:f.group.id,name:'New casino season',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});assert.equal(next.status,200);
 const replay=await f.command(c);assert.equal(replay.status,200);assert.equal(replay.body.result.id,round.id);assert.equal(replay.body.state.group.season,2);assert.equal(replay.body.state.me.cash,100000);
 const old=await f.call('/api/history?group='+f.group.id+'&season=1');assert.equal(old.status,200);const record=old.body.history.casinoRounds.find(r=>r.status==='settled');assert(await verifyCasinoRound(record));
 const other=await f.call('/api/history?group='+f.group.id+'&season=1',undefined,'u2');assert.equal(other.body.history.casinoRounds.length,0);
});
