import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtempSync,rmSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createApplication} from '../src/application.js';
import {createSqliteStore} from '../src/storage.js';
import {createDemo,settle} from '../src/engine.js';
import {upgradeState,createGroup} from '../src/leagues.js';
import {Auth} from '../src/auth.js';

test('HTTP mixed-market/parlay reservation, late scorer result, DNP and replay preserve cents',async()=>{
 const temp=mkdtempSync('/tmp/betclica-markets-http-');
 let app;const server=http.createServer((req,res)=>app.handler(req,res));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 app=await createApplication({env:{NODE_ENV:'test',PUBLIC_ORIGIN:base,AUTH_SECRET:'test-only-expanded-markets-secret-12345',BANCADA_DATA_DIR:temp,ALLOW_DEMO:'1',BETCLICA_AUTO_DEMO:'0'}});
 let cookie='';
 const call=async(path,body)=>{const response=await fetch(base+path,{method:body?'POST':'GET',headers:{Cookie:cookie,...body?{'Content-Type':'application/json',Origin:base,'X-Bancada-Client':'web'}:{}},body:body?JSON.stringify(body):undefined});if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];return {status:response.status,value:await response.json()};};
 const command=body=>({group:'g1',season:1,...body,operation:{id:randomUUID(),createdAt:Date.now()}}),state=async()=>(await call('/api/state?group=g1')).value;
 try{
  assert.equal((await call('/api/auth/demo',{})).status,200);
  const mixed=command({type:'bet',stake:1000,legs:[{event:'e1',outcome:'btts:yes'},{event:'e2',outcome:'double_chance:home_draw'}]});
  const placed=await call('/api/command',mixed);assert.equal(placed.status,200);assert.equal(placed.value.state.me.cash,99000);assert.equal((await call('/api/command',mixed)).value.result.id,placed.value.result.id);
  assert.equal((await call('/api/demo/settle',{event:'e1',result:{winner:'home',home:2,away:1}})).status,200);
  assert.equal((await call('/api/demo/settle',{event:'e2',result:{winner:'draw',home:1,away:1}})).status,200);
  assert.equal((await state()).me.cash,101627);
  const scorer='player:espn:900000001:goals:over:0.5',dnp='player:espn:900000002:goals:over:0.5';
  const stat=await call('/api/command',command({type:'bet',stake:1000,legs:[{event:'e3',outcome:'stat_total:corners:total:over:9.5'},{event:'e8',outcome:'stat_total:shots_on_target:home:over:4.5'}]}));assert.equal(stat.status,200);
  const player=await call('/api/command',command({type:'bet',stake:1000,legs:[{event:'e3',outcome:scorer,market:{kind:'player',point:-99}},{event:'e8',outcome:'total:over:2.5'}]}));assert.equal(player.status,200);assert.equal(player.value.result.legs[0].market.point,.5);
  assert.equal((await call('/api/command',command({type:'bet',stake:1000,legs:[{event:'e3',outcome:dnp}]}))).status,200);
  const before=(await state()).me.cash;
  assert.equal((await call('/api/command',command({type:'bet',stake:1000,legs:[{event:'e3',outcome:'home'},{event:'e3',outcome:scorer}]}))).status,400);assert.equal((await state()).me.cash,before);
  const score={winner:'home',home:2,away:0};assert.equal((await call('/api/demo/settle',{event:'e3',result:score})).status,200);
  assert.equal((await state()).bets.find(b=>b.id===player.value.result.id).status,'pending');
  const result={...score,players:{'espn:900000001':{appeared:true,goals:1},'espn:900000002':{appeared:false,goals:0}},stats:{corners:{home:4,away:6}}};
  assert.equal((await call('/api/demo/settle',{event:'e3',result})).status,200);assert.equal((await call('/api/demo/settle',{event:'e3',result})).status,200);
  assert.equal((await call('/api/demo/settle',{event:'e8',result:{winner:'home',home:2,away:1,stats:{shots_on_target:{home:5,away:1}}}})).status,200);
  const final=await state();assert.equal(final.me.cash,107607);assert.equal(final.bets.find(b=>b.id===player.value.result.id).payout,4370);assert.equal(final.bets.find(b=>b.id===stat.value.result.id).payout,3610);assert(final.bets.some(b=>b.status==='void'&&b.payout===1000));assert.equal(final.me.reserved,0);
 }finally{await new Promise(resolve=>server.close(resolve));await app.close();rmSync(temp,{recursive:true,force:true,maxRetries:3});}
});
for(const [kind,outcome,odds]of [['player','player:espn:900000001:goals:over:0.5',2.3],['stat','stat_total:corners:total:over:9.5',1.9]])test(`activation switch blocks new contracts, preserves replay and expires missing ${kind} data on state reads`,async()=>{
 const state=upgradeState(createDemo()),event=state.events[0];event.demo=false;
 const group=createGroup(state,'u1',{name:'Live activation fixture',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0}),store=await createSqliteStore(':memory:',state);
 const env={NODE_ENV:'test',PUBLIC_ORIGIN:'http://127.0.0.1:4396',PORT:'4396',AUTH_SECRET:'test-only-market-switch-secret-123456'};
 const auth=new Auth(store.db,{secret:env.AUTH_SECRET}),token=await auth.createSession('u1',false);
 const on=await createApplication({env:{...env,EXTENDED_MARKETS:'1'},store}),off=await createApplication({env,store});
 const call=async(app,body)=>{let status,value;await app.handler({method:body?'POST':'GET',url:body?'/api/command':'/api/state?group='+group.id,headers:{host:'127.0.0.1:4396',origin:env.PUBLIC_ORIGIN,'x-bancada-client':'web',cookie:'betclica='+token},body},{setHeader(){},writeHead(code){status=code;},end(text){value=JSON.parse(text);}});return {status,value};};
 const command={type:'bet',group:group.id,season:1,stake:1000,legs:[{event:event.id,outcome,odds}],operation:{id:randomUUID(),createdAt:Date.now()}};
 try{
  assert.equal((await call(off,command)).status,400);assert.equal((await store.read()).wallets[group.id].u1.cash,100000);
  assert.equal((await call(on,command)).status,409,'Old clients must refresh before selecting an expanded market');command.legs[0].marketVersion=1;
  const placed=await call(on,command);assert.equal(placed.status,200);assert.equal((await call(off,command)).value.result.id,placed.value.result.id);
  await store.mutate(s=>{settle(s,event.id,{winner:'home',home:2,away:0});const e=s.events.find(e=>e.id===event.id);e.start=Date.now()-49*3600000;e.settlementDeadline=Date.now()-1;});
  const expired=await call(off);assert.equal(expired.status,200);assert.equal(expired.value.bets[0].status,'void');assert.equal(expired.value.me.cash,100000);assert.equal(expired.value.events.find(e=>e.id===event.id).result,'home');assert.equal((await call(off)).value.me.cash,100000,'Repeated reads must not refund twice');
 }finally{await store.close();}
});
