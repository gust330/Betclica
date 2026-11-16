import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';

export async function checkMarketBoard({S,ev,wait,checks}){
 const click=async selector=>{await ev(`document.querySelector(${JSON.stringify(selector)}).click()`);await ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');};
 const close=()=>click('#sheet [data-action=close]');
 await S('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await click('[data-action=event][data-event=e1]');await wait('!!document.querySelector("#sheet .market-board")');
 await click('#sheet [data-category=goals]');
 assert(await ev('document.querySelector("#sheet .market-panel").innerText.includes("Total de golos")&&document.querySelector("#sheet .market-panel").innerText.includes("Ambas as equipas")'));
 await ev(`document.querySelector('#sheet [data-outcome="btts:yes"]').focus()`);await click('#sheet [data-outcome="btts:yes"]');
 assert(await ev('document.activeElement.dataset.outcome==="btts:yes"&&document.querySelector("#sheet .market-board")'),'Selection must retain focus and the market sheet');
 await click('#sheet [data-category=players]');
 const player=await ev('document.querySelector("#sheet .board-odd").dataset.outcome');
 await click(`#sheet [data-outcome="${player}"]`);
 assert.equal(await ev('document.querySelectorAll("#sheet .board-odd[aria-pressed=true]").length'),1);
 assert(await ev('document.querySelector("#sheet .board-feedback").innerText.includes("substituída")'));
 await click('#sheet [data-action=slip]');assert(await ev('document.querySelector("#sheet").innerText.includes("Avançado da casa")'));
 await click('#sheet [data-action=removeLeg]');await close();
 await click('[data-action=event][data-event=e2]');await click('#sheet [data-category=result]');await click('#sheet [data-outcome="double_chance:home_draw"]');await close();
 await click('[data-action=event][data-event=e1]');await click('#sheet [data-category=goals]');await click('#sheet [data-outcome="total:over:2.5"]');await click('#sheet [data-action=slip]');
 assert.equal(await ev('document.querySelectorAll("#sheet .slip-leg").length'),2);assert(await ev('document.querySelector("#sheet").innerText.includes("ou empate")'));
 await click('#sheet [data-action=removeLeg][data-event=e2]');await click('#sheet [data-action=removeLeg][data-event=e1]');await close();
 checks.push('Grouped goal/player markets preserve focus; same-game selection replaces clearly; mixed-market parlays share the existing slip');
 await click('[data-action=event][data-event=e1]');await click('#sheet [data-category=stats]');assert(await ev('document.querySelector("#sheet .market-panel").innerText.includes("Cantos")&&document.querySelector("#sheet .market-panel").innerText.includes("Remates enquadrados")'));
 await click('#sheet [data-outcome="stat_total:corners:total:over:9.5"]');await click('#sheet [data-action=slip]');assert(await ev('document.querySelector("#sheet").innerText.includes("Cantos")'));await click('#sheet [data-action=removeLeg]');await close();
 await click('[data-action=event][data-event=e4]');await click('#sheet [data-category=stats]');assert(await ev('document.querySelector("#sheet .board-empty").innerText.includes("liquidação suportada")'));await close();
 await click('[data-action=event][data-event=e1]');
 await click('#sheet [data-category=all]');
 for(const [width,height]of [[320,568],[390,844],[1440,1000]]){
  await S('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});
  await ev('new Promise(resolve=>setTimeout(resolve,280))');
  assert(await ev('document.querySelector("#sheet").scrollWidth<=document.querySelector("#sheet").clientWidth+1&&document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),'Market board must fit phone and desktop');
  assert(await ev('[...document.querySelectorAll("#sheet .board-odd,#sheet .market-categories button")].every(b=>b.getBoundingClientRect().height>=44)'),'Market controls need accessible touch targets');
  if(width!==320){await ev('document.querySelector("#sheet").scrollTop=0');const shot=await S('Page.captureScreenshot',{format:'png'});writeFileSync(`shots/markets-${width===390?'mobile':'desktop'}.png`,Buffer.from(shot.data,'base64'));}
 }
 await close();checks.push('Corners and shot markets reach the slip; market board fits 320/390/1440px with 44px targets and honest unavailable categories');
}
