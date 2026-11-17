import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export async function checkEnvironmentMotion({S,ev,wait,checks}){
 await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await S('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await S('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 await ev('document.querySelector(".mobile-nav [data-view=games]").click()');
 const tap=async mode=>{const p=await ev(`(()=>{const r=document.querySelector('[data-action=environment][data-environment=${mode}]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');};
 await ev('(()=>{window.originalEnvironment=document.querySelector(".environment-switch");window.originalEnvironmentMain=document.querySelector("#main");return true})()');await tap('casino');
 const mid=await ev(`(()=>{const main=document.querySelector('#main'),pill=document.querySelector('.environment-active-copy'),a=main.getAnimations()[0],b=pill.getAnimations()[0];if(!a||!b)return null;a.pause();b.pause();a.currentTime=90;b.currentTime=90;return {opacity:Number(getComputedStyle(main).opacity),x:new DOMMatrixReadOnly(getComputedStyle(main).transform).m41,clip:getComputedStyle(pill).clipPath};})()`);
 assert(mid&&mid.opacity>.65&&mid.opacity<1&&mid.x>0&&mid.x<8,'Mode content must pass through a real intermediate frame');
 assert(await ev('window.originalEnvironment===document.querySelector(".environment-switch")&&window.originalEnvironmentMain===document.querySelector("#main")'));
 assert(await ev('document.querySelector(".environment-active-copy").inert&&document.querySelectorAll("[data-action=environment]").length===2'));
 await tap('sports');await tap('casino');assert(await ev('document.querySelector(".environment-active-copy").getAnimations().length<=1&&document.querySelector("#main").getAnimations().length<=1'));await ev('document.querySelector("#main").getAnimations().forEach(a=>a.finish())');
 checks.push('Environment selection slides with synchronized labels, content fades and rapid taps retarget connected controls');
 await ev('document.querySelector("[data-action=environment][data-environment=sports]").focus()');
 await S('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});await S('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await wait('document.querySelector("[data-action=environment][data-environment=sports]").getAttribute("aria-pressed")==="true"');assert.equal(await ev('document.querySelector("#main").getAnimations().length'),0);assert.equal(await ev('document.activeElement.dataset.environment'),'sports');
 checks.push('Keyboard environment changes stay immediate and keep focus on the connected selector');
 await S('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await tap('casino');
 assert.equal(await ev('getComputedStyle(document.querySelector("#main")).transform'),'none');assert.equal(await ev('document.querySelector(".environment-active-copy").getAnimations().length'),0);
 await ev('document.querySelector("#main").getAnimations().forEach(a=>a.finish())');checks.push('Reduced-motion environment changes use a short fade without selector or page travel');
 await S('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
}

export async function checkMotion({S,ev,wait,checks}){
  const media=value=>S('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value}]});
  const viewport=(width,height)=>S('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<1024});
  const point=selector=>ev(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  const tap=async selector=>{
    const {x,y}=await point(selector);
    await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  };
  const screenshot=async name=>{
    const shot=await S('Page.captureScreenshot',{format:'png'});
    writeFileSync(`shots/motion-${name}.png`,Buffer.from(shot.data,'base64'));
  };
  mkdirSync('shots',{recursive:true});
  await viewport(390,844);await media('no-preference');
  await S('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await ev('(()=>{window.motionDock=document.querySelector(".mobile-nav");window.motionNav=document.querySelector(".mobile-nav [data-view=games]");window.motionSidebar=document.querySelector(".sidebar nav");})()');
  const {x,y}=await point('.mobile-nav [data-view=games]');
  await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await sleep(130);
  assert(await ev('getComputedStyle(window.motionNav).transform!=="none"'),'Touch-down must acknowledge the press before release');
  await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await sleep(150);
  await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await S('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  assert.equal(await ev('document.querySelectorAll("[data-pressed]").length'),0,'A cancelled touch must release press feedback');
  await S('Animation.enable');await S('Animation.setPlaybackRate',{playbackRate:.2});
  await tap('.mobile-nav [data-view=league]');
  const middle=await ev(`(()=>{
    const copy=document.querySelector('.dock-active-copy');
    const animation=copy.getAnimations().find(a=>a.transitionProperty==='clip-path');
    if(!animation)return null;
    animation.pause();animation.currentTime=90;
    return {clip:getComputedStyle(copy).clipPath,duration:animation.effect.getTiming().duration};
  })()`);
  assert(middle,'Dock must have a real selection transition');
  assert.equal(middle.duration,180);
  assert(!['inset(0px 75% 0px 0% round 18px)','inset(0px 25% 0px 50% round 18px)'].includes(middle.clip),'Selection must pass through an intermediate frame');
  assert(await ev('window.motionDock===document.querySelector(".mobile-nav")&&window.motionNav===document.querySelector(".mobile-nav [data-view=games]")&&window.motionSidebar===document.querySelector(".sidebar nav")'),'Navigation identity must survive a render');
  assert.equal(await ev('document.querySelectorAll(".mobile-nav button").length'),4,'Presentation copy must not duplicate interactive navigation');
  assert(await ev('document.querySelector(".dock-active-copy").inert&&document.querySelector(".dock-active-copy").getAttribute("aria-hidden")==="true"'));
  await screenshot('dock-midpoint');
  await tap('.mobile-nav [data-view=chat]');await tap('.mobile-nav [data-view=bets]');
  assert.equal(await ev('document.querySelectorAll(".mobile-nav [aria-current=page]").length'),1);
  assert.equal(await ev('document.querySelector(".mobile-nav [aria-current=page]").dataset.view'),'bets');
  assert(await ev('document.querySelector(".dock-active-copy").getAnimations().length<=1'),'Rapid taps must retarget one transition');
  await ev('document.querySelector(".dock-active-copy").getAnimations().forEach(a=>a.finish())');
  checks.push('Real touch press, intermediate dock motion, persistent navigation and rapid-tap retargeting');

  await ev('document.querySelector(".mobile-nav [data-view=games]").focus()');
  await S('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
  await S('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await wait('document.querySelector(".mobile-nav [aria-current=page]").dataset.view==="games"');
  assert.equal(await ev('document.activeElement.id'),'main');
  assert.equal(await ev('document.querySelector(".dock-active-copy").getAnimations().length'),0,'Keyboard navigation must be immediate');
  checks.push('Keyboard navigation remains immediate and focuses the current screen');

  await tap('.header-wallet');await wait('document.querySelector("#sheet").open');
  const entrance=await ev(`(()=>{
    const sheet=document.querySelector('#sheet');
    const animation=sheet.getAnimations().find(a=>a.transitionProperty==='transform');
    if(!animation)return null;
    sheet.getAnimations().forEach(a=>{a.pause();a.currentTime=130;});
    return {y:new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42,height:sheet.getBoundingClientRect().height};
  })()`);
  assert(entrance&&entrance.y>0&&entrance.y<entrance.height,'Phone sheet must travel from its bottom edge');
  await screenshot('sheet-midpoint');
  await ev('document.querySelector("#sheet").getAnimations().forEach(a=>a.finish())');
  await S('Animation.setPlaybackRate',{playbackRate:1});
  await tap('#sheet [data-action=close]');
  assert.equal(await ev('document.querySelector("#sheet").open'),false,'Closing must release native dialog semantics immediately');
  assert(await ev('!!document.querySelector("#sheet .modal-balance")&&getComputedStyle(document.querySelector("#sheet")).display!=="none"'),'Exit must retain content and geometry');
  await tap('.header-wallet');await wait('document.querySelector("#sheet").open');await sleep(300);
  assert(await ev('!!document.querySelector("#sheet .modal-balance")'),'An old close callback must not erase a reopened sheet');
  await tap('#sheet [data-action=close]');await sleep(300);
  assert.equal(await ev('document.querySelector("#sheet").children.length'),0,'Closed private content must be cleared after its exit');
  checks.push('Phone sheet entry/exit frames preserve content, native close semantics and rapid reopen');

  await media('reduce');
  await tap('.mobile-nav [data-view=chat]');
  assert.equal(await ev('document.querySelector(".dock-active-copy").getAnimations().length'),0,'Reduced motion must not slide the dock');
  await tap('.header-wallet');
  assert(await ev('new DOMMatrixReadOnly(getComputedStyle(document.querySelector("#sheet")).transform).m42===0'),'Reduced motion must not translate a sheet');
  assert.equal(await ev('getComputedStyle(document.querySelector("#sheet")).transitionDuration.split(",")[0].trim()'),'0.12s','Reduced motion retains a gentle fade');
  await S('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await S('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  assert.equal(await ev('document.querySelector("#sheet").open'),false);
  checks.push('Reduced motion uses gentle fades without dock or sheet travel; Escape stays immediate');
  await media('no-preference');
  await tap('.mobile-nav [data-view=games]');await sleep(220);await screenshot('mobile');
  await viewport(1440,1000);await sleep(100);await screenshot('desktop');
  const odds='[data-action=odd][data-event=e1][data-outcome=home]';
  await ev(`document.querySelector(${JSON.stringify(odds)}).scrollIntoView({block:'center'})`);
  await tap(odds);
  assert(await ev('document.querySelector(".slip-float").getAnimations().some(a=>a.transitionProperty==="translate")'),'A new slip preview should enter without moving the page');
  for(const preference of ['no-preference','reduce']){
    await media(preference);
    for(const [width,height] of [[1440,1000],[390,844]]){
      await viewport(width,height);await sleep(220);
      const center=await point('.slip-float');
      await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center]});await sleep(130);
      const pressed=await point('.slip-float');
      assert(Math.abs(pressed.x-center.x)<1&&Math.abs(pressed.y-center.y)<1,`Slip press must preserve its phone/desktop anchor with ${preference}`);
      await S('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    }
  }
  await media('no-preference');
  await ev(`document.querySelector(${JSON.stringify(odds)}).scrollIntoView({block:'center'})`);await tap(odds);
  assert.equal(await ev('!!document.querySelector(".slip-float")'),false);
  checks.push('Slip preview enters once; normal/reduced-motion press/cancel preserves phone and desktop anchors');
  await viewport(1440,1000);await ev('window.scrollTo(0,0)');
  await S('Animation.setPlaybackRate',{playbackRate:1});
}
