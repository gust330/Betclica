// End-to-end checks use an isolated SQLite database and a browser owned by this process.
import {DatabaseSync} from 'node:sqlite';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {verifyCasinoRound} from '../public/casino-verify.js';
import {casinoRandom} from '../src/casino.js';
import {drawCrash} from '../public/crash-rules.js';

const temp=mkdtempSync(join(tmpdir(),'bancada-qa-'));
const port=Number(process.env.BANCADA_TEST_PORT||4188),base=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['src/server.js'],{env:{...process.env,EXTENDED_MARKETS:'1',KALSHI_TENNIS:'1',DATABASE_URL:'',VERCEL:'',PORT:String(port),NODE_ENV:'test',PUBLIC_ORIGIN:base,AUTH_SECRET:'test-only-secret-not-for-production',ODDS_API_KEY:'',PROPLINE_API_KEY:'',SPORTS_PROVIDER:'odds-api',SPORTS_FEED_URL:'',RESEND_API_KEY:'',GOOGLE_CLIENT_ID:'',SUPPORT_EMAIL:'help@example.test',BETCLICA_AUTO_DEMO:'0',BANCADA_DATA_DIR:join(temp,'db')},stdio:'ignore'});
const chrome=spawn(process.env.CHROME_PATH || (process.platform==='darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome'),['--headless=new','--remote-debugging-port=0',`--user-data-dir=${join(temp,'chrome')}`,'--no-first-run','--disable-gpu','--disable-extensions','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws;const errors=[];const checks=[];
try {
  for(let i=0;i<100;i++){try{if((await fetch(base)).ok&&existsSync(join(temp,'chrome/DevToolsActivePort')))break;}catch{}await sleep(100);}
  const fixtureDb=new DatabaseSync(join(temp,'db/bancada.sqlite'));
  const fixtureState=JSON.parse(fixtureDb.prepare('SELECT body FROM app WHERE id=1').get().body);
  fixtureState.events.find(e=>e.id==='e2').league='soccer_uefa_champs_league';
  const lisbonDay=new Date(Date.now()+2*86400000).toISOString().slice(0,10);fixtureState.events.find(e=>e.id==='e2').start=Date.parse(lisbonDay+'T00:30:00Z');
  const fixtureId='11111111-1111-4111-8111-111111111111',clientSeed='ab'.repeat(32);let seed;
  for(let i=0;i<5000;i++){const candidate=i.toString(16).padStart(64,'0');if(drawCrash(casinoRandom(candidate,fixtureId,clientSeed,3)).point===186){seed=candidate;break;}}
  assert(seed);fixtureState.casinoRounds=[{id:fixtureId,version:1,user:'u1',group:'g1',season:fixtureState.groups.find(g=>g.id==='g1').season,serverSeed:seed,commitment:createHash('sha256').update(seed).digest('hex'),status:'prepared',at:Date.now(),expiresAt:Date.now()+600000}];
  const secondId='22222222-2222-4222-8222-222222222222';let secondSeed;
  for(let i=0;i<1000;i++){const candidate=i.toString(16).padStart(64,'0'),point=drawCrash(casinoRandom(candidate,secondId,clientSeed,3)).point;if(point>=500&&point<=600){secondSeed=candidate;break;}}
  assert(secondSeed);fixtureState.casinoRounds.push({...fixtureState.casinoRounds[0],id:secondId,serverSeed:secondSeed,commitment:createHash('sha256').update(secondSeed).digest('hex')});
  for(const id of ['33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444']){
   let serverSeed;for(let i=0;i<20000;i++){const candidate=i.toString(16).padStart(64,'0'),point=drawCrash(casinoRandom(candidate,id,clientSeed,3)).point;if(point===186){serverSeed=candidate;break;}}
   assert(serverSeed);fixtureState.casinoRounds.push({...fixtureState.casinoRounds[0],id,serverSeed,commitment:createHash('sha256').update(serverSeed).digest('hex')});
  }
  fixtureDb.prepare('UPDATE app SET body=? WHERE id=1').run(JSON.stringify(fixtureState));fixtureDb.close();
  const cport=readFileSync(join(temp,'chrome/DevToolsActivePort'),'utf8').split('\n')[0];const ver=await(await fetch(`http://127.0.0.1:${cport}/json/version`)).json();
  ws=new WebSocket(ver.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
  let n=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
  const send=(method,params={},sessionId)=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params,sessionId}));});
  const {result:{targetId}}=await send('Target.createTarget',{url:'about:blank'});const {result:{sessionId}}=await send('Target.attachToTarget',{targetId,flatten:true});
  const S=async(method,params={})=>{const r=await send(method,params,sessionId);if(r.error)throw new Error(r.error.message);return r.result;};
  const ev=async expression=>{const r=await S('Runtime.evaluate',{expression:`(async()=>(${expression}))()`,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const wait=async expression=>{for(let i=0;i<80;i++){if(await ev(expression))return;await sleep(100);}throw new Error('Timed out: '+expression);};
  const click=async selector=>{assert(await ev(`!!document.querySelector(${JSON.stringify(selector)})`),'Missing '+selector);await ev(`document.querySelector(${JSON.stringify(selector)}).click()`);await sleep(250);};
  const fill=async(selector,value)=>ev(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await S('Page.enable');await S('Runtime.enable');
  await S('Page.addScriptToEvaluateOnNewDocument',{source:`
   window.crashSockets=[];window.crashFrames=[];window.httpCashouts=[];window.httpLive=0;window.groupReads=0;window.hashes=0;
   const Native=window.WebSocket,realFetch=window.fetch,realDigest=crypto.subtle.digest.bind(crypto.subtle),realRandom=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=value=>value.length===32?(value.fill(0xab),value):realRandom(value);
   crypto.subtle.digest=(...args)=>{window.hashes++;return realDigest(...args);};
   window.WebSocket=class extends Native{
    constructor(url){if(window.blockSockets)throw new Error('test unavailable');super(url);window.crashSockets.push(this);}
    send(raw){const value=JSON.parse(raw);window.crashFrames.push(value);if(value.type==='cashout'){window.sentWithSameButton=document.querySelector('#casino-cashout')===window.pressedCashout;window.hashesAtSend=window.hashes;}return super.send(raw);}
    addEventListener(type,listener,options){return super.addEventListener(type,type==='message'?event=>{
     const frame=JSON.parse(event.data);if(frame.type==='round'&&window.holdLive)return;
     if(frame.type==='ack'&&window.dropAck){window.dropAck=false;window.droppedAck=true;this.close();return;}
     if(frame.type==='ack'&&window.holdAck){window.releaseAck=()=>listener.call(this,event);return;}
     listener.call(this,event);
     if(frame.type==='round'&&frame.body.round.status==='running'&&window.afterRunningSample)window.afterRunningSample();
    }:listener,options);}
   };
   window.fetch=async(input,options)=>{if(String(input).startsWith('/api/state?group='))window.groupReads++;if(String(input).startsWith('/api/casino/round?live=1')){window.httpLive++;if(window.holdLive)throw new TypeError('test live connection lost');}if(String(input)==='/api/command'&&options?.body&&JSON.parse(options.body).type==='casinoCrashCashout')window.httpCashouts.push(JSON.parse(options.body));return realFetch(input,options);};
  `});
  await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await S('Page.navigate',{url:base});await wait('!!document.querySelector("[data-action=enterDemo]")');await click('[data-action=enterDemo]');await wait('document.querySelectorAll(".destination").length===2');
  await click('.destination[data-environment=sports]');await wait('!!document.querySelector(".feature-card")');
  await click('[data-action=environment][data-environment=casino]');await click('[data-action=casinoGame][data-game=crash]');await wait('document.querySelector(".casino-stage")?.dataset.phase==="idle"');await fill('#casino-stake','1');
  const state=()=>ev(`(await(await fetch('/api/state?group=g1&passive=1')).json())`),value=()=>ev('Number(document.querySelector(".crash-live-value").textContent.replace("×","").replace(",","."))');
  const finish=async()=>{await wait('["watching","result"].includes(document.querySelector(".casino-stage")?.dataset.phase)');if(await ev('!!document.querySelector("[data-action=casinoWatchEnd]")'))await click('[data-action=casinoWatchEnd]');await wait('document.querySelector(".casino-stage")?.dataset.phase==="result"');};
  const play=async()=>{await ev('document.querySelector("#casino-form").requestSubmit()');await wait('!!document.querySelector("#casino-cashout")');};
  const press=async()=>ev('(()=>{window.pressedCashout=document.querySelector("#casino-cashout");window.hashesAtClick=window.hashes;window.pressedCashout.click();return true;})()');
  const before=await state();await play();await wait('window.crashSockets.some(s=>s.readyState===1)');await wait('document.querySelector("#casino-cashout")?.getAttribute("aria-disabled")==="false"');
  await sleep(650);const reads=await ev('window.httpLive');await sleep(400);assert.equal(await ev('window.httpLive'),reads,'Healthy socket must suppress HTTP polling');
  const refreshReads=await ev('window.groupReads');
  await ev('document.dispatchEvent(new Event("visibilitychange"))');
  assert.equal(await ev('window.groupReads'),refreshReads,'A healthy round must not wait on a general ranking refresh');
  await ev('window.holdAck=true');await press();await wait('typeof window.releaseAck==="function"');
  assert(await ev('window.sentWithSameButton&&document.querySelector("#casino-cashout")===window.pressedCashout&&window.pressedCashout.disabled'));assert(await ev('window.hashesAtSend===window.hashesAtClick'),'Warm cashout must not hash during dispatch');assert.equal(await ev('window.httpCashouts.length'),0);
  // Sample while the command reply is withheld. The settled-round stream can
  // carry the verified outcome first, while the wallet command remains pending.
  const pendingValues=await ev(`(async()=>{
   const values=[];
   for(let i=0;i<4;i++){
    await new Promise(resolve=>setTimeout(resolve,120));
    values.push(Number(document.querySelector(".crash-live-value").textContent.replace("×","").replace(",",".")));
   }
   return values;
  })()`);
  assert(pendingValues.every((v,i)=>i===0||v>pendingValues[i-1]),'Graph stalled after cashout: '+pendingValues);
  const beforeAck=await value();
  await ev('(()=>{window.holdAck=false;window.releaseAck();return true;})()');await wait('document.querySelector(".casino-stage")?.dataset.phase==="watching"');assert(await value()>=beforeAck,'The acknowledgement rewound the graph');await finish();
  let after=await state();const first=after.casino.rounds[0];assert.equal(first.reason,'manual');assert(await verifyCasinoRound(first));assert.equal(after.me.cash,before.me.cash-100+first.payout);assert(await ev('document.querySelector(".casino-stage").hasAttribute("data-observed-crash")'));
  checks.push('Native WebSocket updates replace live HTTP polling; cashout sends before DOM replacement or hashing and preserves its verified payout');
  await play();assert(await ev('(()=>{const s=document.querySelector(".casino-stage");return !s.hasAttribute("data-observed-crash")&&!s.hasAttribute("data-crashed")&&getComputedStyle(s.querySelector(".casino-art")).color==="rgb(187, 246, 77)"})()'));assert.equal(await value(),0);
  await S('Page.captureScreenshot',{format:'png'}).then(r=>{mkdirSync('shots',{recursive:true});writeFileSync('shots/crash-latency-next-green.png',Buffer.from(r.data,'base64'));});
  await wait('document.querySelector("#casino-cashout")?.getAttribute("aria-disabled")==="false"');await wait('Number(document.querySelector(".crash-live-value").textContent.replace("×","").replace(",","."))>=1.25');await ev('window.dropAck=true');await press();await finish();
  after=await state();const second=after.casino.rounds[0],frames=await ev('window.crashFrames.filter(f=>f.type==="cashout")'),http=await ev('window.httpCashouts');assert.equal(frames.length,2);assert.equal(http.length,1);assert.deepEqual(frames[1].command,http[0]);assert(await ev('window.droppedAck'));assert(await verifyCasinoRound(second));assert.equal(after.me.cash,before.me.cash-200+first.payout+second.payout);
  const signed=cents=>(cents>0?'+':'')+new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(cents/100);
  const myRow=s=>s.ranking.find(row=>row.id===s.user);
  const secondNet=second.payout-second.stake;
  assert(secondNet>0);assert.equal(myRow(after).profit,myRow(before).profit+first.payout-first.stake+secondNet);
  assert((await ev('document.querySelector(".casino-ranking-impact").textContent')).endsWith(signed(secondNet)));
  checks.push('Next round resets green at 0x; a lost socket acknowledgement retries exactly the same durable operation over HTTP and credits once');
  await ev('window.blockSockets=true');await play();await wait('document.querySelector("#casino-cashout")?.getAttribute("aria-disabled")==="false"');await sleep(500);await press();await finish();
  after=await state();const third=after.casino.rounds[0];assert.equal(await ev('window.crashFrames.length'),2);assert.equal(await ev('window.httpCashouts.length'),2);assert(await verifyCasinoRound(third));
  checks.push('Unavailable WebSocket still supports live HTTP updates and cashout through the existing authenticated endpoint');
  await ev('window.blockSockets=false');await play();await wait('document.querySelector("#casino-cashout")?.getAttribute("aria-disabled")==="false"');
  await wait('Number(document.querySelector(".crash-live-value").textContent.replace("×","").replace(",","."))>=1');
  const delayed=await ev(`new Promise(resolve=>{
   window.afterRunningSample=()=>{
    window.afterRunningSample=null;window.holdLive=true;
    const sample=()=>Number(document.querySelector(".crash-live-value").textContent.replace("×","").replace(",","."));
    const values=[sample()];
    for(const delay of [100,240,375])setTimeout(()=>{values.push(sample());if(delay===375)resolve(values);},delay);
   };
  })`);
  assert(delayed.every((v,i)=>i===0||v>delayed[i-1]),'Multiplier must keep moving between delayed packets: '+delayed);
  checks.push('Visible multiplier keeps increasing during a 375ms gap in live updates');
  await sleep(1250);const confirmed=await value();await sleep(1000);assert.equal(await value(),confirmed);assert(confirmed<1.86);assert(await ev('document.querySelector(".crash-status").textContent.includes("último valor confirmado")'));
  await ev('window.holdLive=false');await finish();after=await state();const fourth=after.casino.rounds[0];assert.equal(fourth.reason,'crash');assert.equal(fourth.outcome.point,186);assert.equal(fourth.payout,0);assert(await verifyCasinoRound(fourth));
  checks.push('Stalled socket plus failed live HTTP stays at the last confirmed value, then resynchronizes to the exact committed crash without overshoot');
  const net=[first,second,third,fourth].reduce((sum,round)=>sum+round.payout-round.stake,0);
  assert.equal(myRow(after).profit-myRow(before).profit,net);
  assert.equal(myRow(after).byMode.casino-myRow(before).byMode.casino,net);
  assert((await ev('document.querySelector(".casino-ranking-impact").textContent')).endsWith(signed(-fourth.stake)));
  await click('.mobile-nav [data-view=league]');
  const visibleProfit=await ev('document.querySelector(".ranking-row.is-you .ranking-profit strong").textContent');
  assert.equal(visibleProfit,(myRow(after).profit===0?'+':'')+signed(myRow(after).profit));
  checks.push('Visible league row counts net Crash returns, including a winning cashout retried after a lost reply and a full stake loss');
  const db=new DatabaseSync(join(temp,'db/bancada.sqlite')),raw=JSON.parse(db.prepare('SELECT body FROM app WHERE id=1').get().body);db.close();assert.equal(raw.ledger.filter(l=>l.kind==='casino-stake').length,4);assert.equal(raw.ledger.filter(l=>l.kind==='casino-payout').length,[first,second,third].filter(r=>r.payout>0).length);
  const diagnostics=await ev('(await import("/crash-metrics.js")).crashMetrics.summary()');assert(diagnostics.samples.length<=100);assert(diagnostics.samples.some(s=>s.stage==='dispatch'&&s.transport==='socket'));assert(diagnostics.samples.some(s=>s.stage==='storage_wait'));assert(diagnostics.samples.some(s=>s.stage==='roundtrip'&&s.transport==='http-fallback'));
  assert.deepEqual(errors,[]);const result={checks,errors,diagnostics,pendingMultipliers:pendingValues,delayedMultipliers:delayed};writeFileSync('/tmp/betclica-latency-browser-results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}finally{ws?.close();chrome.kill();server.kill();await sleep(500);rmSync(temp,{recursive:true,force:true});}
