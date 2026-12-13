import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';

export async function checkDateSelector({S,ev,wait,checks}){
  const viewport=(width,height)=>S('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});
  const media=value=>S('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value}]});
  const choose=async key=>{
    const point=await ev(`(()=>{const b=document.querySelector('.fixture-calendar [data-date="${key}"]');b.scrollIntoView({block:'center',inline:'center',behavior:'instant'});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await S('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await S('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  };
  const dates=await ev('[...document.querySelectorAll(".date-day")].map(b=>b.dataset.date)');
  assert(dates.length>=2);
  assert.deepEqual(dates,[...dates].sort(),'Shuffled feed dates must appear chronologically');
  assert(await ev(`(await import('/dates.js')).chronologicalFixtures((await (await fetch('/api/state')).json()).events.filter(e=>!e.result&&e.start>Date.now())).map(e=>e.id).join() === [...document.querySelectorAll('.fixtures .more-markets')].map(b=>b.dataset.event).join()`),'All-games fixtures must be chronological');
  await viewport(390,844);await media('no-preference');
  await S('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await ev('void (window.dateRail=document.querySelector(".fixture-calendar"))');
  await choose(dates[0]);
  await ev('new Promise(resolve=>setTimeout(resolve,200))');
  assert.equal(await ev('document.querySelector("[data-action=datePrevious]").disabled'),true);
  await S('Animation.enable');await S('Animation.setPlaybackRate',{playbackRate:.2});
  await choose(dates[1]);
  const midpoint=await ev(`(()=>{const indicator=document.querySelector('.date-indicator'),animation=indicator.getAnimations().find(a=>a.transitionProperty==='transform');if(!animation)return null;animation.pause();animation.currentTime=90;return {duration:animation.effect.getTiming().duration,x:new DOMMatrixReadOnly(getComputedStyle(indicator).transform).m41,target:parseFloat(indicator.style.transform.slice(11))};})()`);
  assert(midpoint,'Date highlight must have a real moving transition');assert.equal(midpoint.duration,180);assert(midpoint.x<midpoint.target);
  assert(await ev('window.dateRail===document.querySelector(".fixture-calendar")'),'Date rail must survive filtering');
  assert(await ev('document.querySelector(".fixtures").getAnimations().length===1'),'Fixture results must transition with date changes');
  await choose(dates[0]);await choose(dates.at(-1));
  assert.equal(await ev('document.querySelector(".date-day[aria-pressed=true]").dataset.date'),dates.at(-1));
  assert.equal(await ev('document.querySelector("[data-action=dateNext]").disabled'),true);
  assert(await ev('document.querySelector(".date-indicator").getAnimations().length<=1'),'Rapid choices must retarget a single highlight');
  assert(await ev(`(await import('/dates.js')).fixtureDateKey((await (await fetch('/api/state')).json()).events.find(e=>e.id===document.querySelector('.fixtures .more-markets').dataset.event).start) === '${dates.at(-1)}'`),'Rapid choices must show the latest day');
  await ev('document.querySelector(".date-indicator").getAnimations().forEach(a=>a.finish())');
  await S('Animation.setPlaybackRate',{playbackRate:1});
  await choose(dates[0]);await ev('new Promise(resolve=>setTimeout(resolve,220))');
  for(const [width,height] of [[320,568],[390,844],[1440,1000]]){
    await viewport(width,height);await ev('new Promise(resolve=>setTimeout(resolve,220))');
    assert(await ev('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),'Calendar must fit the viewport');
    assert(await ev(`(()=>{const a=document.querySelector('.date-day.selected strong').getBoundingClientRect(),b=document.querySelector('.date-indicator').getBoundingClientRect();return Math.abs(a.x-b.x)<1&&Math.abs(a.y-b.y)<1;})()`),'Highlight must align with the selected number after resize');
    if(width!==320){await ev('window.scrollTo({top:0,behavior:"instant"})');const shot=await S('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});writeFileSync(`shots/date-selector-${width===390?'mobile':'desktop'}.png`,Buffer.from(shot.data,'base64'));}
  }
  checks.push('Chronological dates and games, persistent rail, intermediate date motion, rapid retargeting and responsive alignment');
  await viewport(390,844);await media('reduce');await choose(dates[1]);
  assert(await ev('!document.querySelector(".date-indicator").getAnimations().some(a=>a.transitionProperty==="transform")'));
  assert(await ev('document.querySelector(".fixtures").getAnimations().every(a=>a.effect.getKeyframes().every(k=>!k.transform||k.transform==="none"))'),'Reduced motion must only fade results');
  await media('no-preference');
  await ev(`document.querySelector('.date-day[data-date="${dates[0]}"]').focus()`);
  await S('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});
  await S('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await wait(`document.querySelector('.date-day[aria-pressed=true]')?.dataset.date==='${dates[0]}'`);
  assert.equal(await ev('document.activeElement.dataset.date'),dates[0]);
  assert.equal(await ev('document.querySelector(".date-indicator").getAnimations().length'),0);
  await ev('document.querySelector("[data-action=dateNext]").click()');
  assert.equal(await ev('document.querySelector(".date-day.selected").dataset.date'),dates[1]);
  await ev('document.querySelector("[data-action=datePrevious]").click()');
  assert.equal(await ev('document.querySelector(".date-day.selected").dataset.date'),dates[0]);
  await choose('all');
  assert.equal(await ev('document.querySelector(".date-all").getAttribute("aria-pressed")'),'true');
  checks.push('Date filtering preserves keyboard focus, immediate keyboard response, reduced-motion fades and all-games reset');
  await ev(`(()=>{window.realDateNow=Date.now;})()`);
  await ev(`(async()=>{const state=await(await fetch('/api/state')).json(),afterKickoff=Math.max(...state.events.filter(e=>!e.result).map(e=>e.start))+1;Date.now=()=>afterKickoff;})()`);
  await choose(dates[0]);
  assert.equal(await ev('document.querySelectorAll(".date-day,.fixtures .match-card").length'),0);
  assert(await ev('document.querySelector(".date-all").getAttribute("aria-pressed")==="true"&&[...document.querySelectorAll(".calendar-arrow")].every(b=>b.disabled)'),'Expired days must reset to all games and disable navigation');
  await ev('(()=>{Date.now=window.realDateNow;document.querySelector("[data-action=sport][data-sport=all]").click();})()');
  checks.push('A date that expires between rendering and clicking resets safely to an empty calendar');
}
