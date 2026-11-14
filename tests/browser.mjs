// End-to-end checks use an isolated SQLite database and a browser owned by this process.
import {DatabaseSync} from 'node:sqlite';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const temp=mkdtempSync(join(tmpdir(),'bancada-qa-'));
const port=Number(process.env.BANCADA_TEST_PORT||4183),base=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['src/server.js'],{env:{...process.env,DATABASE_URL:'',VERCEL:'',PORT:String(port),NODE_ENV:'test',PUBLIC_ORIGIN:base,AUTH_SECRET:'test-only-secret-not-for-production',ODDS_API_KEY:'',PROPLINE_API_KEY:'',SPORTS_PROVIDER:'odds-api',SPORTS_FEED_URL:'',RESEND_API_KEY:'',GOOGLE_CLIENT_ID:'',BETCLICA_AUTO_DEMO:'0',BANCADA_DATA_DIR:join(temp,'db')},stdio:'ignore'});
const chrome=spawn('/usr/bin/google-chrome',['--headless=new','--remote-debugging-port=0',`--user-data-dir=${join(temp,'chrome')}`,'--no-first-run','--disable-gpu','--disable-extensions','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws;const errors=[];const checks=[];
try {
  for(let i=0;i<100;i++){try{if((await fetch(base)).ok&&existsSync(join(temp,'chrome/DevToolsActivePort')))break;}catch{}await sleep(100);}
  const fixtureDb=new DatabaseSync(join(temp,'db/bancada.sqlite'));
  const fixtureState=JSON.parse(fixtureDb.prepare('SELECT body FROM app WHERE id=1').get().body);
  fixtureState.events.find(e=>e.id==='e2').league='soccer_uefa_champs_league';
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
  await S('Page.enable');await S('Runtime.enable');await S('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await S('Page.navigate',{url:base});await wait('!!document.querySelector("[data-action=enterDemo]")');checks.push('Explicit sign-in screen before demo entry');await click('[data-action=enterDemo]');await wait('!!document.querySelector(".feature-card")');
  await wait('document.querySelector(".match-card:has([data-event=e2]) .match-top")?.innerText.includes("UEFA Champions League")');
  await S('Emulation.setDeviceMetricsOverride',{width:320,height:568,deviceScaleFactor:1,mobile:true});
  assert(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'Competition title overflows phone');
  assert.equal(await ev('document.querySelector(".match-card:has([data-event=e2]) .match-top").innerText.includes("soccer_")'),false);
  checks.push('Existing API competition keys render as original names on narrow phones');
  await S('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  assert((await ev('document.body.innerText')).includes('Demonstração'));checks.push('Clear demo identity');
  assert((await ev('document.title')).startsWith('Betclica'));
  assert.equal(await ev('document.querySelector(".wordmark").textContent'),'Betclica');
  assert(!(await ev('document.body.innerText')).toLowerCase().includes('bancada'));checks.push('Betclica name replaces previous visible branding');
  await click('[data-action="mode"][data-mode="pools"]');await click('[data-action="enterPool"]');
  assert(await ev(`Array.from(document.querySelectorAll('#enter-form select option')).every(o=>['home','away','draw'].includes(o.value))`));await click('[data-action="close"]');await click('[data-action="mode"][data-mode="sportsbook"]');checks.push('Pool entry offers only valid winner/draw picks');
  await click('[data-action="event"][data-event="e2"]');await click('#sheet [data-action="odd"][data-outcome="total:over:2.5"]');
  assert((await ev('document.querySelector("#sheet").innerText')).includes('Mais de 2.5'));await click('[data-action="removeLeg"]');await click('[data-action="close"]');checks.push('Totals market feeds the same stake drawer');
  await click('[data-action="odd"][data-event="e1"][data-outcome="home"]');await click('[data-action="slip"]');
  assert(await ev('document.querySelector("#sheet").open'));assert.equal(await ev('document.activeElement.closest("dialog")?.id'),'sheet');
  await fill('#bet-form [name=stake]','20');await ev('document.querySelector("#bet-form").requestSubmit()');await wait('!!document.querySelector(".bet-receipt")');
  assert.equal(await ev('(await (await fetch("/api/state")).json()).me.cash'),98000);checks.push('Stake drawer → real server reservation → ticket');
  await click('[data-action="share"]');await wait('!!document.querySelector(".shared-receipt")');
  await fill('#chat-input','O meu rascunho');await click('[data-action="reply"]');assert.equal(await ev('document.querySelector("#chat-input").value'),'O meu rascunho');
  await click('[data-action="react"]');assert.equal(await ev('document.querySelector("#chat-input").value'),'O meu rascunho');checks.push('Reply and reaction preserve unsent draft');
  await fill('#chat-input','Teste da Betclica <script>alert(1)</script>');await ev('document.querySelector("#chat-form").requestSubmit()');await wait('document.querySelector(".messages").innerText.includes("Teste da Betclica")');
  assert.equal(await ev('document.querySelectorAll(".messages script").length'),0);checks.push('Shared receipt, persisted chat, HTML escaped');
  await click('.sidebar [data-action="nav"][data-view="games"]');await click('[data-action="event"][data-event="e1"]');await click('[data-action="settle"][data-result="home"]');await wait('!document.querySelector("#sheet").open');
  assert.equal(await ev('(await (await fetch("/api/state")).json()).me.cash'),102700);checks.push('Settlement → €47 return → €27 profit');
  await click('.sidebar [data-action="nav"][data-view="league"]');assert((await ev('document.querySelector(".ranking-list").innerText')).includes('27,00'));checks.push('Net-profit ranking reflects settled winnings');
  for(const [width,height] of [[320,844],[390,844],[768,1024],[1280,900],[1920,1080]]){
    await S('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});await sleep(100);
    assert(await ev('document.documentElement.scrollWidth <= window.innerWidth+1'),`Overflow at ${width}`);
  }checks.push('Ranking has no horizontal overflow at 320/390/768/1280/1920');
  await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await S('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await click('.mobile-nav [data-action="nav"][data-view="games"]');
  assert(await ev('document.documentElement.scrollWidth<=innerWidth+1'),'Mobile games overflow');
  await click('[data-action="mode"][data-mode="friends"]');await click('[data-action="newChallenge"]');
  await S('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await S('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});assert.equal(await ev('document.querySelector("#sheet").open'),false);checks.push('Mobile navigation, reduced motion and Escape dismissal');
  await click('[data-action="mode"][data-mode="sportsbook"]');await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  const targetIssues=await ev(`Array.from(document.querySelectorAll('button')).filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&(r.width<43||r.height<43)}).map(e=>({text:e.innerText,label:e.getAttribute('aria-label'),width:e.offsetWidth,height:e.offsetHeight}))`);
  assert.deepEqual(targetIssues,[],'Small touch targets');checks.push('Visible mobile controls meet 44px minimum');
  await click('.header-wallet');await click('[data-action="results"]');assert(await ev('!!document.querySelector("#sheet [data-action=event]")'));checks.push('All unsettled demo events accessible from wallet');
  await click('[data-action="close"]');
  await S('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  for(const [width,height] of [[320,568],[360,800],[390,844],[430,932],[844,390],[932,430]]){
    await S('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    await sleep(100);
    assert(await ev('getComputedStyle(document.querySelector(".mobile-nav")).display!=="none"'),`Missing phone dock at ${width}x${height}`);
    assert(await ev('getComputedStyle(document.querySelector(".sidebar")).display==="none"'),`Desktop sidebar on phone at ${width}`);
    for(const v of ['games','bets','league','chat']){
      await click(`.mobile-nav [data-view="${v}"]`);
      assert(await ev('document.documentElement.scrollWidth<=innerWidth+1'),`Overflow in ${v} at ${width}x${height}`);
      assert.equal(await ev('document.querySelectorAll(".mobile-nav [aria-current=page]").length'),1);
      assert(await ev(`(()=>{const dock=document.querySelector('.mobile-nav').getBoundingClientRect();const items=[...document.querySelectorAll('.mobile-nav button')].map(b=>b.getBoundingClientRect());return items.length===4&&items.every(r=>r.width>=44&&r.height>=44&&Math.abs(r.top-items[0].top)<1&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight)&&dock.bottom<=innerHeight})()`),`Dock geometry at ${width}`);
      assert(await ev(`Array.from(document.querySelectorAll('input,select,textarea')).filter(e=>e.getBoundingClientRect().width>0).every(e=>parseFloat(getComputedStyle(e).fontSize)>=16)`),`Input zoom risk in ${v} at ${width}`);
    }
  }checks.push('All four phone screens fit portrait and landscape with one horizontal dock and 16px inputs');
  await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await click('.mobile-brand');assert(await ev('!!document.querySelector("#sheet [data-action=switchProfile]")'));await click('[data-action="close"]');checks.push('Phone logo button opens profile controls');
  await click('.mobile-nav [data-view="games"]');
  await click('[data-action="odd"][data-event="e2"][data-outcome="home"]');
  for(const [width,height,bottom,left,right] of [[390,844,34,0,0],[932,430,21,47,47]]){
    await S('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
    await ev(`(()=>{const s=document.documentElement.style;s.setProperty('--safe-bottom','${bottom}px');s.setProperty('--safe-left','${left}px');s.setProperty('--safe-right','${right}px');return true})()`);
    assert(await ev(`(()=>{const d=document.querySelector('.mobile-nav').getBoundingClientRect(),s=document.querySelector('.slip-float').getBoundingClientRect();return d.bottom<=innerHeight-${bottom}-12&&s.bottom<=d.top-10&&d.left>=${left}&&d.right<=innerWidth-${right}})()`),'Safe area or slip/dock overlap');
    assert(await ev(`Array.from(document.querySelectorAll('.mobile-nav button')).every(b=>{const r=b.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b})`),'Dock covered by another element');
    await ev(`document.querySelector('[data-action=connections]').scrollIntoView({block:'end'})`);
    assert(await ev(`document.querySelector('[data-action=connections]').getBoundingClientRect().bottom<document.querySelector('.slip-float').getBoundingClientRect().top`),'Footer action covered by floating controls');
    await ev('window.scrollTo(0,0)');
    mkdirSync('shots',{recursive:true});const frame=await S('Page.captureScreenshot',{format:'png'});writeFileSync(`shots/phone-${width}.png`,Buffer.from(frame.data,'base64'));
  }checks.push('Notch/home-indicator insets, slip separation, dock hit testing and last-action clearance');
  await ev(`(()=>{const s=document.documentElement.style;['--safe-bottom','--safe-left','--safe-right'].forEach(p=>s.removeProperty(p));return true})()`);
  // Request boundary: cookie-bearing mutations from another origin must be rejected.
  const denied=await fetch(base+'/api/command',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://untrusted.example','X-Bancada-Client':'web'},body:JSON.stringify({type:'message',group:'g1',text:'bad'})});assert.equal(denied.status,403);checks.push('Cross-origin mutation rejected');
  await click('.mobile-brand');await click('[data-action="logout"]');await wait('!!document.querySelector("[data-action=enterDemo]")');
  await click('[data-action="enterDemo"]');await wait('!!document.querySelector(".group-button")');
  await click('.group-button');await click('[data-action="createGroup"]');
  await fill('#create-group-form [name=name]','Liga E2E');await fill('#create-group-form [name=bankroll]','1500');
  await ev('document.querySelector("#create-group-form").requestSubmit()');await wait('document.querySelector(".group-button").innerText.includes("Liga E2E")');
  assert.equal(await ev('(await (await fetch("/api/state")).json()).me.cash'),102700); // Default GET still selects the original league.
  assert((await ev('document.querySelector(".header-wallet").innerText')).includes('1500'));checks.push('Explicit demo entry and host-defined league bankroll through UI');
  await click('.mobile-nav [data-view="league"]');await click('[data-action="rules"]');await click('[data-action="promotion"]');await fill('#promotion-form [name=percent]','15');await ev('document.querySelector("#promotion-form").requestSubmit()');await wait('!document.querySelector("#sheet").open');
  await click('.mobile-nav [data-view="games"]');assert((await ev('document.querySelector(".boost-banner").innerText')).includes('+15%'));checks.push('Equal promotion proposal applies after majority approval');
  await click('.group-button');await click('[data-action="invite"]');const invite=await ev('document.querySelector("#invite-link").value');assert(invite.includes('invite='));await click('[data-action="close"]');
  await click('.group-button');await click('[data-action="switchGroup"][data-group="g1"]');await click('.mobile-brand');await click('[data-action="switchProfile"][data-user="u2"]');
  await click('.group-button');await click('[data-action="joinGroup"]');await fill('#join-group-form [name=invite]',invite);await ev('document.querySelector("#join-group-form").requestSubmit()');
  await wait('document.querySelector(".group-button").innerText.includes("Liga E2E")');assert((await ev('document.querySelector(".header-wallet").innerText')).includes('1500'));checks.push('Invite join gives a separate equal bankroll through UI');
  assert.deepEqual(errors,[],'Browser runtime errors');
  mkdirSync('shots',{recursive:true});await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  const shot=await S('Page.captureScreenshot',{format:'png'});writeFileSync('shots/verified-mobile.png',Buffer.from(shot.data,'base64'));
  writeFileSync('shots/browser-results.json',JSON.stringify({checks,errors,at:new Date().toISOString()},null,2));console.log(checks.map(c=>'PASS '+c).join('\n'));
}finally{ws?.close();chrome.kill();server.kill();await sleep(500);rmSync(temp,{recursive:true,force:true});}
