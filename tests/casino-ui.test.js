import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync} from 'node:child_process';
import {casinoArt,casinoHistory,casinoView,mountCasino,casinoAction,casinoForm,resetCasino} from '../public/casino-ui.js';import {createDemo,execute,snapshot} from '../src/engine.js';import {upgradeState} from '../src/leagues.js';
import {crashMultiplier,crashTime} from '../public/crash-rules.js';
import {createHash} from 'node:crypto';
import {casinoRandom,resolveCasinoCrash} from '../src/casino.js';
import {drawCrash} from '../public/crash-rules.js';
import {crashContinuation,crashScene} from '../public/casino-motion.js';

function liveFixture(t,round={}){
 let elapsed=0,frame;const elements=new Map();
 const element=selector=>{if(!elements.has(selector))elements.set(selector,{textContent:'',setAttribute(){},focus(){},querySelector:element});return elements.get(selector);};
 const stage={isConnected:true,dataset:{game:'crash'},querySelector:element};
 t.mock.method(performance,'now',()=>elapsed);
 t.mock.timers.enable({apis:['setTimeout']});
 t.after(resetCasino);
 for(const [key,value]of Object.entries({document:{querySelector:selector=>selector==='.casino-stage'?stage:element(selector)},sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},matchMedia:()=>({matches:false,addEventListener(){}}),requestAnimationFrame:fn=>(frame=fn,1),cancelAnimationFrame:()=>{}})){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key);Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
 }
 const d=snapshot(upgradeState(createDemo()),'u1','g1');d.casino.running={id:'timing-test',status:'running',version:3,game:'crash',startedAt:1000000,serverNow:crashTime(1000000,185),stake:1000,settings:{auto:0},commitment:'ab'.repeat(32),...round};
 let html;
 const ctx={current:()=>d,render(){html=casinoView(d);stage.dataset.phase=html.match(/data-phase="([^"]+)"/)?.[1];mountCasino(ctx);},api:()=>new Promise(()=>{})};
 resetCasino();ctx.render();
 return {ctx,d,stage,html:()=>html,text:()=>element('.crash-live-value').textContent,quote:()=>element('strong').textContent,status:()=>element('.crash-status').textContent,advance:ms=>{elapsed+=ms;frame();},async poll(){t.mock.timers.tick(250);await Promise.resolve();await Promise.resolve();}};
}
test('a delayed running update cannot display 2x past a hidden 1.86x crash',t=>{
 const f=liveFixture(t);assert(parseFloat(f.text().replace(',','.'))<=1.85);f.advance(1600);
 assert.equal(f.text(),'1,85×','Stop at the last confirmed running time while waiting for the server');
});
test('the live multiplier advances between irregular confirmations without passing the latest sample',async t=>{
 const f=liveFixture(t),initial=f.d.casino.running.serverNow;
 let serverNow=initial;
 f.ctx.api=async()=>({round:{...f.d.casino.running,serverNow}});
 const hundredths=()=>Math.round(Number(f.text().replace('×','').replace(',','.'))*100);
 // A slow reply followed by a burst leaves a longer gap before the next poll.
 for(const gap of [240,200,160,200,180]){
  f.advance(gap);serverNow+=gap;await f.poll();
 }
 const horizon=serverNow;
 for(let i=0;i<5;i++){
  const previous=hundredths();f.advance(75);
  assert(hundredths()>previous,'Multiplier froze between routine updates');
  assert(crashTime(f.d.casino.running.startedAt,hundredths())<=horizon);
 }
});
test('a confirmed launch enables cashout immediately while the buffered graph is still at zero',async t=>{
 const startedAt=1000000,f=liveFixture(t,{startedAt,serverNow:startedAt-100});
 let commands=0;
 f.ctx.command=async()=>{commands++;throw new Error('test connection failure');};
 await casinoAction('casinoCashout',{},f.ctx);assert.equal(commands,0);
 f.ctx.api=async()=>({round:{...f.d.casino.running,serverNow:startedAt+40}});
 await f.poll();f.advance(16);assert.equal(f.text(),'0,00×');
 await casinoAction('casinoCashout',{},f.ctx);assert.equal(commands,1);
});
test('cashout pins its pending amount while confirmed game animation continues',async t=>{
 const f=liveFixture(t);let reject;f.ctx.command=()=>new Promise((_,no)=>{reject=no;});
 const pending=casinoAction('casinoCashout',{},f.ctx),pressed=f.text(),quote=f.quote();
 f.ctx.api=async()=>({round:{...f.d.casino.running,serverNow:f.d.casino.running.serverNow+500}});
 await f.poll();f.advance(500);
 try{assert.notEqual(f.text(),pressed);assert.equal(f.quote(),quote);}finally{reject(new Error('test connection failure'));await pending;}
});
test('cashout dispatches immediately and updates pending controls without rendering the workspace',async t=>{
 const f=liveFixture(t);let renders=0,commands=0,reject;
 f.ctx.render=()=>{renders++;};
 f.ctx.command=()=>{commands++;assert.equal(renders,0,'Dispatch must precede any full render');return new Promise((_,no)=>{reject=no;});};
 const pending=casinoAction('casinoCashout',{},f.ctx);
 try{assert.equal(commands,1);assert.equal(renders,0);assert.equal(f.stage.dataset.phase,'cashing');await casinoAction('casinoCashout',{},f.ctx);assert.equal(commands,1);}
 finally{reject?.(new Error('test disconnected'));await pending;}
});
test('fresh confirmations interpolate forward, ignore older samples and visibly pause when stale',async t=>{
 const f=liveFixture(t),original=f.d.casino.running.serverNow;
 f.ctx.api=async()=>({round:{...f.d.casino.running,serverNow:original+500}});
 const start=f.text();await f.poll();assert.equal(f.text(),start);f.advance(250);
 const intermediate=f.text();assert.notEqual(intermediate,start);f.advance(250);
 const confirmed=f.text();assert.notEqual(confirmed,intermediate);
 f.ctx.api=async()=>({round:{...f.d.casino.running,serverNow:original-500}});
 await f.poll();f.advance(2000);
 const expected=crashMultiplier(f.d.casino.running.startedAt,original+500)/100;
 assert.equal(f.text(),expected.toFixed(2).replace('.',',')+'×');
 const last=f.text();f.advance(500);assert.equal(f.text(),last);assert.match(f.status(),/último valor confirmado/);
});
test('a verified cashout continues locally, survives remounts and skips without changing its payout',async t=>{
 const id='timing-test',clientSeed='ab'.repeat(32);let serverSeed,outcome;
 for(let i=0;i<100;i++){serverSeed=i.toString(16).padStart(64,'0');outcome=drawCrash(casinoRandom(serverSeed,id,clientSeed,3));if(outcome.point>=500)break;}
 assert(outcome.point>=500);
 const commitment=createHash('sha256').update(serverSeed).digest('hex'),f=liveFixture(t,{id,clientSeed,commitment});
 const record=resolveCasinoCrash({...f.d.casino.running,serverSeed,outcome},crashTime(1000000,190),true),original=JSON.stringify(record);let commands=0,reads=0;
 f.ctx.command=async()=>{commands++;f.d.casino.running=null;return record;};f.ctx.api=async()=>{reads++;throw new Error('offline');};
 await casinoAction('casinoCashout',{},f.ctx);assert.equal(f.stage.dataset.phase,'watching');assert.match(f.html(),/Retorno confirmado/);
 const cashed=f.text();f.advance(2000);assert.notEqual(f.text(),cashed);assert.equal(JSON.stringify(record),original);
 const progressed=f.text();f.ctx.render();assert.equal(f.text(),progressed,'Remount must preserve elapsed continuation time');
 await casinoAction('casinoCashout',{},f.ctx);await casinoAction('casinoWatchEnd',{},f.ctx);
 assert.equal(f.stage.dataset.phase,'result');assert.match(f.html(),/Quebrou em|Limite da ronda/);assert.match(f.html(),/Levantaste em 1,90×/);
 assert.equal(commands,1);assert.equal(reads,0);assert.equal(JSON.stringify(record),original);
});
for(const restart of ['submit','restore'])test(`a new Crash round clears the red paid continuation on ${restart}`,async t=>{
 const id='timing-test',clientSeed='ab'.repeat(32);let serverSeed,outcome;
 for(let i=0;i<100;i++){serverSeed=i.toString(16).padStart(64,'0');outcome=drawCrash(casinoRandom(serverSeed,id,clientSeed,3));if(outcome.point>=500&&outcome.point<10000)break;}
 assert(outcome.point>=500&&outcome.point<10000);
 const commitment=createHash('sha256').update(serverSeed).digest('hex'),f=liveFixture(t,{id,clientSeed,commitment});
 const record=resolveCasinoCrash({...f.d.casino.running,serverSeed,outcome},crashTime(1000000,190),true);
 f.ctx.command=async()=>{f.d.casino.running=null;return record;};
 await casinoAction('casinoCashout',{},f.ctx);await casinoAction('casinoWatchEnd',{},f.ctx);
 assert.match(f.html(),/data-observed-crash="true"/);
 const next={...f.d.casino.running,id:'next-round',status:'running',version:3,game:'crash',startedAt:2000000,serverNow:2000000,stake:100,settings:{auto:0},commitment:'cd'.repeat(32)};
 if(restart==='restore'){f.d.casino.running=next;f.ctx.render();}
 else{
  const NativeFormData=globalThis.FormData;
  t.mock.method(globalThis,'FormData',function(){const data=new NativeFormData();data.set('auto','0');return data;});
  f.ctx.cents=()=>100;
  f.ctx.command=async command=>{
   if(command.type==='casinoPrepare')return {id:next.id,status:'prepared',commitment:next.commitment};
   assert.equal(command.type,'casinoCrashStart');
   assert.doesNotMatch(f.html(),/data-observed-crash|data-crashed|Retorno confirmado|Levantaste em/,'The next entry must clear the old result before the start reply');
   return next;
  };
  await casinoForm({id:'casino-form',querySelector:()=>({value:'1'})},f.ctx);
 }
 assert.equal(f.stage.dataset.phase,'live');
 assert.doesNotMatch(f.html(),/data-observed-crash|data-crashed|Retorno confirmado|Levantaste em/);
 assert.equal(f.text(),'0,00×');
 assert.equal(record.payout,1900,'Starting again must preserve the previous paid receipt');
});
test('continuation uses the exact committed crash or safety cap in both live versions',()=>{
 for(const version of [2,3])for(const point of [500,10000,10001]){
  const record={version,startedAt:1000000,finishedAt:crashTime(1000000,200,version),cashout:200,outcome:{point},payout:2000};
  assert.equal(crashContinuation(record).value,200);
  const middle=crashContinuation(record,1000);assert(middle.value>200&&middle.value<point);assert(!middle.done);
  const end=crashContinuation(record,Infinity);assert(end.done);assert.equal(end.value,Math.min(point,10000));assert.equal(end.crashed,point<=10000);
  const scene=crashScene(record.startedAt,end.now,end.value,version,record.finishedAt);assert(scene.cashout[0]<scene.x);assert(scene.cashout.every(Number.isFinite));assert.equal(record.payout,2000);
 }
});
test('roulette and wheel visibly bind their selected sector and orientation to the result',()=>{
 for(const [number,index]of [[0,0],[1,23],[17,8],[36,13]]){const html=casinoArt('roulette',{outcome:{number}});assert(html.includes(`data-outcome="${number}"`));assert.equal(Number(html.match(/data-rotation="([^"]+)"/)[1]),-(index+.5)*360/37);assert(html.includes('#9c393b')&&html.includes('#181d16')&&html.includes('#2d694d'));}
 for(const sector of [0,3,11]){const html=casinoArt('wheel',{outcome:{sector}});assert(html.includes(`data-outcome="${sector}"`));assert.equal(Number(html.match(/data-rotation="([^"]+)"/)[1]),-(sector+.5)*30);}
});
test('unused expired commitments are not rendered as money receipts',()=>{
 const html=casinoHistory([{status:'expired',id:'unused',serverSeed:'unused'}]);assert(!html.includes('NaN'));assert(!html.includes('Invalid Date'));assert(!html.includes('casino-receipt'));
});
test('downloaded proof format verifies with the standalone CLI and rejects a changed payout',()=>{
 const s=upgradeState(createDemo()),prepared=execute(s,'u1',{type:'casinoPrepare',group:'g1'}),record=execute(s,'u1',{type:'casinoPlay',group:'g1',game:'coin',settings:{side:'heads'},stake:100,round:prepared.id,commitment:prepared.commitment,clientSeed:'ab'.repeat(32)}),dir=mkdtempSync(join(tmpdir(),'casino-proof-')),path=join(dir,'round.json');
 try{writeFileSync(path,JSON.stringify(record));assert(execFileSync(process.execPath,['scripts/verify-casino.mjs',path],{encoding:'utf8'}).includes('VERIFIED'));writeFileSync(path,JSON.stringify({...record,payout:record.payout+1}));assert.throws(()=>execFileSync(process.execPath,['scripts/verify-casino.mjs',path],{stdio:'pipe'}),error=>error.status===1);}finally{rmSync(dir,{recursive:true,force:true});}
});
