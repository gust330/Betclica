import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {randomUUID} from 'node:crypto';import {WebSocket} from 'ws';
import {createApplication} from '../src/application.js';import {createSqliteStore,createPostgresStore} from '../src/storage.js';import {createDemo} from '../src/engine.js';import {upgradeState,createGroup} from '../src/leagues.js';import {Auth} from '../src/auth.js';import {crashTime} from '../public/crash-rules.js';import {verifyCasinoRound} from '../public/casino-verify.js';
import {attachCrashChannel} from '../src/crash-channel.js';
async function fixture(t,options={}){
 t.mock.timers.enable({apis:['Date'],now:1900000000000});
 const s=upgradeState(createDemo()),group=createGroup(s,'u1',{name:'Crash channel',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});group.members.push('u2');s.wallets[group.id].u2={cash:100000,grants:0,rescues:0};
 const url=process.env.TEST_CRASH_DATABASE_URL;
 if(url&&(!['localhost','127.0.0.1'].includes(new URL(url).hostname)||!new URL(url).pathname.endsWith('_test')))throw new Error('Use a disposable localhost database ending in _test.');
 const store=url?await createPostgresStore(url,{migrate:true,initial:s}):await createSqliteStore(':memory:',s);
 if(url)await store.db.query('UPDATE app SET body=?,revision=0 WHERE id=1',[JSON.stringify(s)]);
 let app;const server=http.createServer((req,res)=>app.handler(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port,secret='test-only-crash-channel-secret-12345678';app=await createApplication({store,env:{NODE_ENV:'test',PUBLIC_ORIGIN:base,AUTH_SECRET:secret,ALLOW_DEMO:'0',CRASH_REALTIME:options.realtime}});
 const auth=new Auth(store.db,{secret}),tokens={u1:await auth.createSession('u1',false),u2:await auth.createSession('u2',false)};
 const channel=attachCrashChannel(server,{getApplication:async()=>app,interval:20,maxAge:4000,...options});
 t.after(async()=>{await channel.close();await new Promise(resolve=>server.close(resolve));await app.close();});
 const command=async(c,user='u1',application=app)=>{let status,body,headers={};await application.handler({method:'POST',url:'/api/command',headers:{host:new URL(base).host,origin:base,'x-bancada-client':'web',cookie:'betclica='+tokens[user]},body:{group:group.id,season:1,...c,operation:c.operation||{id:randomUUID(),createdAt:Date.now()}}},{setHeader:(k,v)=>headers[k.toLowerCase()]=v,writeHead:(s,h)=>{status=s;for(const [k,v]of Object.entries(h||{}))headers[k.toLowerCase()]=v;},end:data=>body=JSON.parse(data)});return {status,body,headers};};
 const prepared=(await command({type:'casinoPrepare'})).body.result,start={type:'casinoCrashStart',rulesVersion:3,game:'crash',round:prepared.id,commitment:prepared.commitment,clientSeed:'ab'.repeat(32),stake:1000,settings:{auto:0}},running=(await command(start)).body.result;
 const open=(user='u1',origin=base,id=prepared.id)=>new Promise((resolve,reject)=>{const socket=new WebSocket(base.replace('http','ws')+'/api/casino/live?group='+group.id+'&id='+id,{headers:{Origin:origin,...tokens[user]?{Cookie:'betclica='+tokens[user]}:{}}});const frames=[];socket.on('message',raw=>frames.push(JSON.parse(raw)));socket.on('error',()=>{});socket.once('open',()=>resolve({socket,frames}));socket.once('unexpected-response',(_,res)=>{res.resume();resolve({status:res.statusCode});});socket.once('error',reject);});
 const frame=async(connection,predicate)=>{for(let i=0;i<200;i++){const found=connection.frames.find(predicate);if(found)return found;await new Promise(r=>setTimeout(r,10));}throw new Error('Missing channel frame');};
 return {app,store,base,group,tokens,auth,command,open,frame,prepared,start,running};
}
test('Crash channel admits only same-origin authenticated owners and never sends future points',async t=>{
 const f=await fixture(t);
 assert.equal((await f.open('u1','https://attacker.invalid')).status,403);assert.equal((await f.open('none')).status,401);assert.equal((await f.open('u2')).status,404);
 const c=await f.open(),update=await f.frame(c,m=>m.type==='round');assert.equal(update.body.round.id,f.prepared.id);assert.equal(update.body.round.status,'running');assert(!update.body.state);
 for(const key of ['serverSeed','outcome','payout','num'])assert(!(key in update.body.round));
 c.socket.send(JSON.stringify({type:'cashout',requestId:'wrong-round',command:{type:'casinoCrashCashout',group:f.group.id,round:'another-round',season:1,operation:{id:randomUUID(),createdAt:Date.now()}}}));
 assert.equal((await f.frame(c,m=>m.requestId==='wrong-round')).status,400);assert.equal((await f.store.read()).wallets[f.group.id].u1.cash,99000);
});
test('concurrent socket/HTTP cashout and a cold replay settle and credit once with verifiable proofs',async t=>{
 const f=await fixture(t,{interval:10000}),c=await f.open();await f.frame(c,m=>m.type==='round');t.mock.timers.setTime(crashTime(f.running.startedAt,50));
 const command={type:'casinoCrashCashout',group:f.group.id,round:f.prepared.id,season:1,operation:{id:randomUUID(),createdAt:Date.now()},multiplier:10000,decisionAt:0};
 c.socket.send(JSON.stringify({type:'cashout',requestId:'exit',command}));const httpResult=await f.command(command),ack=await f.frame(c,m=>m.requestId==='exit');
 assert.equal(ack.status,200);assert.equal(httpResult.status,200);assert.equal(ack.body.result.cashout,50);assert.equal(ack.body.state.me.cash,99500);assert(await verifyCasinoRound(ack.body.result,f.prepared.commitment,f.start));
 const receipt=c.frames.find(m=>m.type==='round'&&m.body.round.status==='settled');
 assert(receipt);assert(c.frames.indexOf(receipt)<c.frames.indexOf(ack));
 assert(!receipt.body.state);assert.deepEqual(receipt.body.round,ack.body.result);
 const cold=await createApplication({store:f.store,env:{NODE_ENV:'test',PUBLIC_ORIGIN:f.base,AUTH_SECRET:'test-only-crash-channel-secret-12345678',ALLOW_DEMO:'0'}}),replay=await f.command(command,'u1',cold);
 assert.equal(replay.body.state.me.cash,99500);assert.equal(replay.body.result.id,ack.body.result.id);
 const s=await f.store.read();assert.equal(s.ledger.filter(l=>l.kind==='casino-stake').length,1);assert.equal(s.ledger.filter(l=>l.kind==='casino-payout').length,1);
 assert.match(ack.timing,/cashout_total;dur=/);assert.match(httpResult.headers['server-timing'],/storage_wait;dur=/);
});
test('socket updates recheck session revocation and close instead of retaining account access',async t=>{
 const f=await fixture(t),c=await f.open();await f.frame(c,m=>m.type==='round');const closed=new Promise(resolve=>c.socket.once('close',code=>resolve(code)));
 await f.auth.logout(f.tokens.u1);assert.equal((await f.frame(c,m=>m.type==='error')).status,401);assert.equal(await closed,1008);
});
test('connections rotate before function expiry and oversized or unsupported messages cannot move money',async t=>{
 const f=await fixture(t,{maxAge:100}),c=await f.open();await f.frame(c,m=>m.type==='round');
 c.socket.send(JSON.stringify({type:'casinoPlay',requestId:'not-cashout'}));assert.equal((await f.frame(c,m=>m.requestId==='not-cashout')).status,400);
 const code=await new Promise(resolve=>c.socket.once('close',resolve));assert.equal(code,1012);
 const large=await f.open();large.socket.send('x'.repeat(5000));assert.equal(await new Promise(resolve=>large.socket.once('close',resolve)),1009);
 assert.equal((await f.store.read()).wallets[f.group.id].u1.cash,99000);
});
test('HTTP-only mode refuses channel upgrades while keeping authoritative cashout available',async t=>{
 const f=await fixture(t,{realtime:'0'});assert.equal((await f.open()).status,503);t.mock.timers.setTime(crashTime(f.running.startedAt,50));
 const response=await f.command({type:'casinoCrashCashout',round:f.prepared.id});assert.equal(response.status,200);assert.equal(response.body.state.config.crashRealtime,false);assert.equal(response.body.result.cashout,50);assert(await verifyCasinoRound(response.body.result));
});
