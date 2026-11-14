import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';

export async function checkTeamLogos({S,ev,wait,checks}){
  await ev(`Promise.all([...document.querySelectorAll('.team-logo')].map(image=>{image.loading='eager';return image.decode();}))`);
  assert.equal(await ev('document.querySelectorAll(".team-logo").length'),14,'Featured and every demonstration team game need real crests');
  assert(await ev(`Array.from(document.querySelectorAll('.team-logo')).every(image=>image.naturalWidth>0&&image.currentSrc.startsWith(location.origin+'/assets/teams/')&&image.alt===''&&image.closest('.team-crest').getAttribute('aria-hidden')==='true')`),'Crests must decode locally and avoid duplicate screen-reader labels');
  assert(await ev(`Array.from(document.querySelectorAll('.team-crest')).every(badge=>badge.textContent.trim()==='')`),'Team badges must no longer contain initials');
  assert.equal(await ev('document.querySelector(".match-card:has([data-event=e6]) .team-logo").getAttribute("src")'),'/assets/teams/basketball-125611.webp','Basketball Madrid must not use the football identity');
  assert.equal(await ev('document.querySelectorAll(".match-card .team-crest.logo-unavailable").length'),4,'Individual tennis players use sport icons instead of invented team crests');
  checks.push('Featured/fixture football, NBA and EuroLeague crests decode locally without duplicate accessible names or team initials');

  const before=await ev(`(()=>{window.brokenTeamLogo=document.querySelector('.team-tile .team-logo');const r=window.brokenTeamLogo.parentElement.getBoundingClientRect();window.brokenTeamLogo.src='/assets/teams/not-found.webp';return {width:r.width,height:r.height};})()`);
  await wait('window.brokenTeamLogo.hidden&&window.brokenTeamLogo.parentElement.classList.contains("logo-unavailable")');
  const after=await ev(`(()=>{const badge=window.brokenTeamLogo.parentElement,r=badge.getBoundingClientRect();return {width:r.width,height:r.height,fallback:getComputedStyle(badge.querySelector('svg')).display,name:badge.parentElement.querySelector('small').textContent};})()`);
  assert.equal(after.width,before.width);assert.equal(after.height,before.height);assert.notEqual(after.fallback,'none');assert.equal(after.name,'FC Porto');
  await ev('document.querySelector(".sport-tab[data-sport=all]").click()');
  await wait('document.querySelector(".team-tile .team-logo")!==window.brokenTeamLogo');
  await ev('document.querySelector(".team-tile .team-logo").decode()');
  checks.push('A failed crest keeps its sport fallback, team name and card geometry; a later render recovers');

  mkdirSync('shots',{recursive:true});
  for(const [width,height,name] of [[390,844,'mobile'],[1440,1000,'desktop']]){
    await S('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<1024});
    await ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    assert(await ev('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),'Logo cards must remain inside the viewport');
    const shot=await S('Page.captureScreenshot',{format:'png'});writeFileSync(`shots/team-logos-${name}.png`,Buffer.from(shot.data,'base64'));
  }
}
