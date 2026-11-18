import {prepareCommandOperation,releaseCashoutPreparation,prepareCashoutOperation} from './command-operations.js';
import {createCrashChannel} from './crash-channel.js';
import {crashMetrics} from './crash-metrics.js';
import {casinoView,casinoAction,casinoForm,casinoInput,casinoHistory,resetCasino,mountCasino} from './casino-ui.js';
import {competitionName} from './competitions.js';
import {fixtureDateKey,fixtureDateLabel,chronologicalFixtures,fixtureDays} from './dates.js';
import { payoutCents } from './money.js';
import {selectionLabel,bookmakerLabel,filterMarketQuotes,quoteUpdatedAt,supportsBetting,quoteNeedsRefresh,canSelectQuote} from './markets.js';
import {teamLogo} from './team-logos.js';
import {marketBoard,marketContent,syncMarketBoard} from './market-board.js';
import {entryView,lobbyView,accountAction,accountForm,inviteFromLink,statResultFields,readStatResult} from './accounts.js';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(n/100);
const signedMoney=n=>(n>=0?'+':'')+money(n);
const profitClass=n=>n>=0?'positive':'negative';
const odd=n=>n.toFixed(2).replace('.',',');
const time=t=>new Intl.DateTimeFormat('pt-PT',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Lisbon'}).format(t);
const paths={home:'M3 10 12 3l9 7v10H3V10Zm6 10v-7h6v7',games:'M7 3H4v18h3M17 3h3v18h-3M4 8h16M4 16h16M10 8v8m4-8v8',ticket:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4V5Zm11 0v3m0 3v2m0 3v3',trophy:'M8 3h8v6a4 4 0 0 1-8 0V3Zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 1v6m-5 2h10',chat:'M21 11a9 9 0 0 1-9 9H3l2-4a9 9 0 1 1 16-5ZM8 11h.01M12 11h.01M16 11h.01',arrow:'M5 12h14m-5-5 5 5-5 5',chevron:'m9 5 7 7-7 7',down:'m6 9 6 6 6-6',plus:'M12 5v14M5 12h14',close:'m6 6 12 12M6 18 18 6',search:'M21 21l-5-5m2-6a7 7 0 1 1-14 0 7 7 0 0 1 14 0',bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4',wallet:'M20 7H4V4h14v3M4 7v13h17V7m0 5h-6v4h6',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM10 2h4l1 3 3 1 3-1 2 4-2 2v3l2 2-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 2-2v-3L1 9l2-4 3 1 3-1 1-3',shield:'m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6l9-4Zm-4 9 3 3 5-6',users:'M16 21v-3a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v3m18 0v-3a4 4 0 0 0-3-4M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8m8 0a4 4 0 0 1 0 8',football:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5 4 3-2 5h-4l-2-5 4-3Zm0-5v5m9 3-5 0m2 8-4-3m-8 3 4-3m-7-5h5',basketball:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3v18M5 5c8 3 6 11 14 14M19 5c-8 3-6 11-14 14',bolt:'m13 2-9 12h7l-1 8 10-13h-7l0-7',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v6l4 2',check:'m5 12 4 4L19 6',send:'m3 3 19 9-19 9 4-9-4-9Zm4 9h15',calendar:'M4 5h16v16H4V5Zm3-3v6m10-6v6M4 10h16',globe:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18',logout:'M10 3H3v18h7m4-15 6 6-6 6m-6-6h12',copy:'M8 8h13v13H8V8ZM3 16V3h13',info:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 8v6m0-10v1'};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.info}"/></svg>`;
function teamBadge(event,side,featured=false){
  const source=teamLogo(event,side);
  return `<span class="team-crest ${source?'':'logo-unavailable'}" aria-hidden="true">${source?`<img class="team-logo" src="${esc(source)}" alt="" width="128" height="128" loading="${featured?'eager':'lazy'}" decoding="async">`:''}${icon(event.sport)}</span>`;
}
let bootstrap;
let environment='sports';
let environmentAnimation=null;
const crashChannel=createCrashChannel();
let preparedCashout=null,cashoutInputAt=null;
let data,view='games',sport='all',mode='sportsbook',date='all',query='',legs=[],boost=false,reply=null,busy=false,drafts={},olderMessages=[],olderContext=[],olderReceipts=[],olderLedger=[],olderMessagePage=null,olderLedgerPage=null,invitePrompted='',olderActivity={bets:[],challenges:[],pools:[]},olderActivityPages={};
const sheet=$('#sheet');
let sheetOpener,sheetCleanup,pressedButton;
let quoteVersion=0,quoteLoads=0,polling=false;const quoteRequests=new Map();
document.documentElement.dataset.input='keyboard';
function releasePress(){pressedButton?.removeAttribute('data-pressed');pressedButton=null;}
document.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  document.documentElement.dataset.input='pointer';releasePress();
  pressedButton=event.target.closest('button:not(:disabled)');pressedButton?.setAttribute('data-pressed','');
},{capture:true,passive:true});
document.addEventListener('pointerup',event=>{if(event.isPrimary)releasePress();},true);
document.addEventListener('pointercancel',event=>{if(event.isPrimary)releasePress();},true);
window.addEventListener('blur',releasePress);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releasePress();else pollLiveState().catch(()=>{});});
document.addEventListener('keydown',()=>{releasePress();document.documentElement.dataset.input='keyboard';},true);
document.addEventListener('error',event=>{
  const image=event.target;
  if(image?.matches?.('img.team-logo')){image.hidden=true;image.closest('.team-crest')?.classList.add('logo-unavailable');}
},true);
const user=id=>data.users.find(u=>u.id===id)||{name:'Membro',initials:'?',color:'silver'};
const avatar=(u,size='')=>`<span class="avatar ${esc(u.color)} ${size}" aria-hidden="true">${esc(u.initials)}</span>`;
const outcome=selectionLabel;
const btn=(action,label,cls='',attrs='')=>`<button class="${cls}" data-action="${action}" ${attrs}>${label}</button>`;
function notify(text){$('#toast').textContent=text;$('#toast').classList.add('visible');clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('#toast').classList.remove('visible'),4000);}
const operationStorage='betclica-pending-commands';
function pendingOperations(){try{return JSON.parse(sessionStorage.getItem(operationStorage)||'{}');}catch{throw new Error('Permite o armazenamento desta sessão para confirmar operações em segurança.');}}
function saveOperations(value){try{sessionStorage.setItem(operationStorage,JSON.stringify(value));}catch{throw new Error('Não foi possível guardar a confirmação. Verifica o armazenamento do navegador antes de tentar.');}}
function canonical(value){if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));return value;}
async function commandOperationKey(body){
 const actor=data.user;
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(body))));
 return [actor,body.group,Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')].join(':');
}
async function prepareCommand(body){return prepareCommandOperation(await commandOperationKey(body),body,{pending:pendingOperations,save:saveOperations});}
function releasePrepared(slot){releaseCashoutPreparation(slot,{pending:pendingOperations,save:saveOperations});}
function watchCrash(round,onRound){
 const identity=[data.user,data.group.id,data.group.season,round.id].join(':');
 if(preparedCashout?.identity!==identity){
  const previous=preparedCashout;preparedCashout=null;try{releasePrepared(previous);}catch{}
  const slot=preparedCashout={identity,user:data.user,group:data.group.id,season:data.group.season,round:round.id,sent:false};
  prepareCashoutOperation(slot,{type:'casinoCrashCashout',round:round.id,group:slot.group,season:slot.season},{key:commandOperationKey,isCurrent:value=>preparedCashout===value,pending:pendingOperations,save:saveOperations}).catch(()=>{});
 }
 const slot=preparedCashout;
 if(data.config?.crashRealtime!==false)crashChannel.watch({group:data.group.id,id:round.id},onRound);
 return ()=>{if(preparedCashout!==slot)return;preparedCashout=null;crashChannel.stop();try{releasePrepared(slot);}catch{}};
}
async function api(path,body,timeout=45000){
 let key,transport='http';const started=performance.now(),cashout=path==='/api/command'&&body?.type==='casinoCrashCashout';
 const context=cashout?{user:data.user,group:data.group.id,season:data.group.season}:null;
 if(path==='/api/command'){
  const slot=preparedCashout,ready=cashout&&slot?.user===data.user&&slot.group===body.group&&slot.season===body.season&&slot.round===body.round?slot.ready:null;
  if(cashout&&slot)slot.sent=true;
  const prepared=ready&&Date.now()-ready.body.operation.createdAt<86400000?ready:await prepareCommand(body);
  key=prepared.key;body=prepared.body;
 }
 let r,value;
 try{
  const pending=cashout?crashChannel.request(body):null;
  if(cashout){crashMetrics.record('dispatch',performance.now()-(cashoutInputAt??started),pending?'socket':'http');cashoutInputAt=null;}
  if(pending){
   transport='socket';try{const response=await pending;r={status:response.status,ok:response.status>=200&&response.status<300};value=response.body;crashMetrics.server(response.timing,transport);}
   catch{if(data?.user!==context.user||data?.group.id!==context.group||data?.group.season!==context.season)throw new Error('Contexto alterado.');transport='http-fallback';}
  }
  if(!r){r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json','X-Bancada-Client':'web'},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)}:{signal:AbortSignal.timeout(timeout)});value=await r.json();if(cashout)crashMetrics.server(r.headers.get('server-timing'),transport);}
  if(cashout)crashMetrics.record('roundtrip',performance.now()-started,transport);
 }
 catch{throw new Error(key?'A ligação foi interrompida. A operação pode ter sido registada. Confere o estado e tenta novamente com os mesmos dados para recuperar a confirmação.':'Não foi possível ligar ao servidor. Tenta novamente.');}
 if(key&&(r.ok||r.status>=400&&r.status<500&&![408,429].includes(r.status)&&value.retryable!==true&&value.reason!=='operation_expired')){const pending=pendingOperations();delete pending[key];saveOperations(pending);}
 if(!r.ok){const error=new Error(value.error||'Não foi possível concluir.');error.reason=value.reason;error.status=r.status;if(value.reason==='operation_expired')error.operationKey=key;throw error;}
 if(cashout){const acknowledged=performance.now();requestAnimationFrame(()=>crashMetrics.record('presentation',performance.now()-acknowledged,transport));}
 return value;
}
function showError(error){
  let target=sheet.open?sheet.querySelector('.form-error'):$('.page-error')||$('.chat-error');
  if(error.operationKey&&!target){modal('Revê a operação','<p class="section-description">Confere as apostas, a carteira ou a conversa antes de confirmar outra vez.</p>');target=sheet.querySelector('.form-error');}
  if(target)target.innerHTML=esc(error.message)+(error.operationKey?btn('reviewOperation','Já conferi o estado · rever e confirmar de novo','subtle-button full',`data-key="${esc(error.operationKey)}"`):'');else notify(error.message);
}
function renderEntry(){ $('#app').innerHTML=entryView(bootstrap); }
function resetGroupUi(){crashChannel.stop();cashoutInputAt=null;environmentAnimation?.cancel();environmentAnimation=null;resetCasino();legs=[];boost=false;reply=null;olderMessages=[];olderContext=[];olderReceipts=[];olderLedger=[];olderMessagePage=null;olderLedgerPage=null;olderActivity={bets:[],challenges:[],pools:[]};olderActivityPages={};}
function promptInvite(){const invite=inviteFromLink(),key=bootstrap.account?.id+':'+invite;if(invite&&key!==invitePrompted&&!sheet.open){invitePrompted=key;accountAction('joinGroup',null,accountContext());}}
function receiveState(next){const changed=data?.user!==next.user||data?.group.id!==next.group.id||data?.group.season!==next.group.season;data=next;if(changed)resetGroupUi();}
async function refresh(){bootstrap=await api('/api/bootstrap');if(!bootstrap.account){data=null;resetGroupUi();renderEntry();return;}const group=bootstrap.groups.some(g=>g.id===data?.group.id)?data.group.id:bootstrap.groups[0]?.id;if(!group){data=null;$('#app').innerHTML=lobbyView(bootstrap);promptInvite();return;}receiveState(await api(`/api/state?group=${encodeURIComponent(group)}`));render();promptInvite();}
async function openGroup(id){data=await api('/api/state?group='+encodeURIComponent(id));bootstrap=await api('/api/bootstrap');resetGroupUi();render();}
function visibleMessage(m){if(m.removed||data.users.some(u=>u.id===m.user&&u.deleted))return {...m,text:'Mensagem removida.',receipt:null,reply:null,reactions:{},removed:true};return {...m,reactions:Object.fromEntries(Object.entries(m.reactions).map(([emoji,ids])=>[emoji,ids.filter(id=>data.group.members.includes(id))]))};}
function allMessages(){return [...new Map([...olderMessages,...(data.messages||[])].map(m=>[m.id,m])).values()].map(visibleMessage).sort((a,b)=>a.at-b.at);}
function replyMessage(id){const m=[...allMessages(),...(data.replyContext||[]),...olderContext].find(m=>m.id===id);return m?visibleMessage(m):undefined;}
function activityRecords(type){return [...new Map([...olderActivity[type],...data[type]].map(record=>[record.id,record])).values()].sort((a,b)=>b.at-a.at);}
function activityMore(type){return (olderActivityPages[type]||data.activityPages?.[type])?.hasMore?btn('olderActivity','Carregar histórico anterior','subtle-button full',`data-type="${type}"`):'';}
function allReceipts(){return [...new Map([...olderReceipts,...(data.receipts||data.bets)].map(b=>[b.id,b])).values()];}
function accountContext(){return {data,bootstrap,api,refresh,renderEntry,modal,sheet,notify,command,current:()=>data,openGroup,archiveView,clearAccountUi:()=>{drafts={};resetGroupUi();}};}
async function command(c){if(busy)throw new Error('Aguarda a confirmação da operação anterior.');const season=data.group.season,context={user:data.user,group:data.group.id};busy=true;$('#app').setAttribute('aria-busy','true');try{if(c.type!=='casinoCrashCashout')await ensureCommandQuotes(c);const result=await api('/api/command',{...c,group:data.group.id,season});if(data?.user!==context.user||data?.group.id!==context.group)return result.result;receiveState(result.state);if(c.type==='react'&&result.result?.id)olderMessages=olderMessages.map(m=>m.id===result.result.id?result.result:m);if(c.type!=='casinoCrashCashout'||season!==data.group.season||!$('#casino-cashout'))render();if(season!==data.group.season){sheet.close();throw new Error('Confirmação recuperada da época '+season+'. Revê os dados da época atual antes de voltar a enviar.');}return result.result;}catch(error){if(error.reason==='odds_changed')await refresh().catch(()=>{});if(error.reason==='season_changed'){sheet.close();await refresh().catch(()=>{});}throw error;}finally{busy=false;$('#app').removeAttribute('aria-busy');}}
function captureUi(){
  const messages=$('.messages'),active=document.activeElement;let selector;
  if(active?.closest('#app')){if(active.id)selector='#'+CSS.escape(active.id);else if(active.dataset.action){const scope=active.closest('.mobile-nav,.sidebar,.topbar,#main');selector=(scope?.id?'#'+scope.id:scope?'.'+scope.classList[0]:'#app')+' '+Object.entries(active.dataset).map(([k,v])=>'[data-'+k.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())+'="'+CSS.escape(v)+'"]').join('');}}
  return {messages:messages?{top:messages.scrollTop,bottom:messages.scrollHeight-messages.clientHeight-messages.scrollTop<24}:null,dateScroll:$('.date-strip')?.scrollLeft,selector,start:active?.selectionStart,end:active?.selectionEnd};
}
function restoreUi(saved){
  const messages=$('.messages');if(messages)messages.scrollTop=!saved.messages||saved.messages.bottom?messages.scrollHeight:saved.messages.top;
  if($('.date-strip')&&saved.dateScroll!==undefined)$('.date-strip').scrollLeft=saved.dateScroll;
  const active=saved.selector&&$(saved.selector);if(active){active.focus({preventScroll:true});if(typeof saved.start==='number')try{active.setSelectionRange(saved.start,saved.end);}catch{}}
}
function renderShell(html){
  const app=$('#app'),next=document.createElement('template');next.innerHTML=html;
  const dock=app.querySelector('.mobile-nav'),sidebar=app.querySelector('.sidebar');
  if(!dock||!sidebar){app.replaceChildren(next.content);return;}
  // Navigation stays connected, including through commands and background refreshes.
  sidebar.querySelector('.sidebar-bottom').replaceWith(next.content.querySelector('.sidebar-bottom'));
  const switcher=app.querySelector('.environment-switch'),nextSwitcher=next.content.querySelector('.environment-switch');
  if(switcher&&nextSwitcher){
    switcher.hidden=nextSwitcher.hidden;
    switcher.querySelector('.environment-tabs').dataset.environment=environment;
    for(const button of switcher.querySelectorAll('[data-action=environment]'))button.setAttribute('aria-pressed',String(button.dataset.environment===environment));
  }
  const main=app.querySelector('#main'),nextMain=next.content.querySelector('#main');
  main.replaceChildren(...nextMain.childNodes);
  // Keep the workspace, selector and main connected: moving them through a
  // detached template cancels CSS transitions, even when node identity survives.
  for(const selector of ['.topbar','.right-rail','.page-footer'])app.querySelector(selector).replaceWith(next.content.querySelector(selector));
  for(const button of app.querySelectorAll('.nav-item[data-view]')){
    const selected=button.dataset.view===view;
    button.classList.toggle('active',selected);button.setAttribute('aria-current',selected?'page':'false');
  }
  const slip=app.querySelector('.slip-float'),nextSlip=next.content.querySelector('.slip-float');
  if(slip&&nextSlip)slip.innerHTML=nextSlip.innerHTML;
  else if(slip)slip.remove();
  else if(nextSlip)app.append(nextSlip);
}
function casinoContext(){return {current:()=>data,command,api,render,modal,sheet,cents,receive:receiveState,watchCrash,crashHealthy:crashChannel.healthy};}
function switchEnvironment(next){
  if(!['sports','casino'].includes(next)||next===environment&&view==='games')return;
  const previous=$('#main'),style=environmentAnimation&&previous?getComputedStyle(previous):null;
  const from=style?{opacity:style.opacity,transform:style.transform}:null,direction=next==='casino'?1:-1;
  environmentAnimation?.cancel();environmentAnimation=null;environment=next;view='games';render();
  if(document.documentElement.dataset.input==='keyboard')return;
  const fadeOnly=matchMedia('(prefers-reduced-motion: reduce)').matches||!!$('#casino-cashout');
  const frames=fadeOnly?[{opacity:from?.opacity||.7},{opacity:1}]:[from||{opacity:.65,transform:`translateX(${direction*8}px)`},{opacity:1,transform:'none'}];
  const animation=$('#main').animate(frames,{duration:fadeOnly?120:180,easing:getComputedStyle(document.documentElement).getPropertyValue('--ease').trim()});
  environmentAnimation=animation;animation.finished.catch(()=>{}).finally(()=>{if(environmentAnimation===animation)environmentAnimation=null;});
}
function render(){
  const saved=captureUi();
  const navs=[['games','games','Jogos'],['bets','ticket','Apostas'],['league','trophy','Liga'],['chat','chat','Conversa']];
  const nav=navs.map(([key,i,label])=>btn('nav',`${icon(i)}<span>${label}</span>${key==='chat'?'<span class="nav-dot"></span>':''}`,`nav-item ${view===key?'active':''}`,`data-view="${key}" aria-current="${view===key?'page':'false'}"`)).join('');
  renderShell(`<aside class="sidebar"><a class="wordmark" href="/"><img src="/assets/mark.svg" width="38" height="38" alt="">Betclica</a><div class="side-label">O TEU CLUBE PRIVADO</div><nav aria-label="Navegação principal">${nav}</nav><div class="side-divider"></div><div class="side-label">A TUA ÉPOCA</div>${btn('rules',`${icon('calendar')}<span>Regras da liga</span>`,'nav-item')}${btn('wallet',`${icon('wallet')}<span>Carteira</span>`,'nav-item')}<div class="sidebar-bottom"><div class="virtual-note">${icon('shield')}<div><strong>O jogo é a sério.<br>O dinheiro é virtual.</strong><p>Sem depósitos ou levantamentos.</p></div></div>${btn('profile',`${avatar(data.me)}<span><strong>${esc(data.me.name)}</strong><small>${data.account?.demo?'Demonstração':'Conta privada'}</small></span>${icon('down')}`,'profile-button')}</div></aside>
  <div class="workspace"><header class="topbar">${btn('profile','<img src="/assets/mark.svg" width="32" height="32" alt="">','mobile-brand','aria-label="Abrir perfil"')}${btn('groups',`<span class="group-symbol">${icon('users')}</span><span>${esc(data.group.name)}<small>${data.group.demo?'Demonstração':'Liga privada'} · ${data.group.members.length} amigos</small></span>${icon('down')}`,'group-button')}<div class="header-actions"><span class="demo-badge">${data.group.demo?'Demonstração':'Liga privada'}</span>${btn('wallet',`${icon('wallet')}<strong>${money(data.me.cash)}</strong><span class="mini-label">virtual</span>`,'header-wallet')}${btn('activity',icon('bell'),'icon-button','aria-label="Ver atividade"')}${btn('profile',avatar(data.me),'header-avatar','aria-label="Abrir o teu perfil"')}</div></header>
  <div class="environment-switch" ${view!=='games'?'hidden':''} role="group" aria-label="Ambiente de jogo"><div class="environment-tabs" data-environment="${environment}">${btn('environment','Desporto','environment-tab',`data-environment="sports" aria-pressed="${environment==='sports'}"`)}${btn('environment','Casino','environment-tab',`data-environment="casino" aria-pressed="${environment==='casino'}"`)}<span class="environment-active-copy" aria-hidden="true" inert><span>Desporto</span><span>Casino</span></span></div><span>A mesma liga. A mesma carteira.</span></div><div class="page-layout"><main id="main" tabindex="-1">${data.group.end<=Date.now()?`<section class="season-ended" role="status"><strong>Esta época terminou.</strong><p>${data.group.host===data.user?'Liquida as entradas pendentes e abre a próxima época nas regras.':'O anfitrião pode abrir a próxima época depois de liquidar as entradas pendentes.'}</p>${btn('rules','Ver regras e próxima época','subtle-button')}</section>`:''}${view==='games'?(environment==='casino'?casinoView(data):gamesView()):view==='bets'?betsView():view==='league'?leagueView():chatView()}</main><aside class="right-rail" aria-label="A tua liga">${walletCard()}${rankingCard()}${friendsCard()}</aside></div>
  <footer class="page-footer"><span>Uma liga entre amigos. Euros sempre virtuais.</span><span>${data.group.demo?'Dados e perfis de demonstração':'Acesso privado · EUR virtual'} · ${btn('connections','Ver ligações','text-button')}</span></footer></div>
  <nav class="mobile-nav glass" aria-label="Navegação móvel">${nav}<div class="dock-active-copy" aria-hidden="true" inert>${navs.map(([key,i,label])=>`<span class="nav-item" data-destination="${key}">${icon(i)}<span>${label}</span></span>`).join('')}</div></nav>${legs.length&&environment==='sports'?btn('slip',`${icon('ticket')}<span>Boletim <b>${legs.length}</b></span><strong>${odd(legs.reduce((a,l)=>a*l.odds,1))}</strong>${icon('chevron')}`,'slip-float glass'):''}`);
  const index=navs.findIndex(([key])=>key===view);
  $('.dock-active-copy').style.clipPath=`inset(0 ${(3-index)*25}% 0 ${index*25}% round 18px)`;
  if($('#chat-input'))$('#chat-input').value=drafts[`${data.group.id}:${data.user}`]||'';
  restoreUi(saved);
  positionDateIndicator();
  mountCasino(casinoContext());
  if(view!=='games'||$('#casino-cashout')){environmentAnimation?.cancel();environmentAnimation=null;}
}
function positionDateIndicator(){
  const calendar=$('.fixture-calendar');if(!calendar)return;
  const indicator=calendar.querySelector('.date-indicator'),selected=calendar.querySelector('.date-day.selected');
  if(!selected){indicator.removeAttribute('data-visible');return;}
  const moving=indicator.hasAttribute('data-visible');
  if(!moving)indicator.style.transition='none';
  indicator.style.transform=`translateX(${selected.offsetLeft+(selected.offsetWidth-40)/2}px)`;
  indicator.setAttribute('data-visible','');
  if(!moving){indicator.getBoundingClientRect();indicator.style.removeProperty('transition');}
}
window.addEventListener('resize',positionDateIndicator);
function upcomingFixtures(){return chronologicalFixtures(data.events.filter(e=>!e.result&&e.start>Date.now()&&supportsBetting(e)));}
function dateSelector(days){
  const selected=days.findIndex(day=>day.key===date),current=days[selected]||days[0];
  const month=key=>fixtureDateLabel(key+'T12:00:00Z',{month:'long',year:'numeric'});
  const title=!current?'Calendário de jogos':date!=='all'||days[0].key.slice(0,7)===days.at(-1).key.slice(0,7)?month(current.key):`${month(days[0].key)} — ${month(days.at(-1).key)}`;
  return `<section class="fixture-calendar" data-days="${esc(JSON.stringify(days))}" aria-label="Calendário de jogos"><div class="calendar-header"><div><p class="calendar-title">${esc(title)}</p><span>Hora de Lisboa</span></div><div class="calendar-navigation">${btn('datePrevious',icon('chevron'),'calendar-arrow previous',`aria-label="Data anterior com jogos" ${selected<=0?'disabled':''}`)}${btn('dateNext',icon('chevron'),'calendar-arrow',`aria-label="Próxima data com jogos" ${selected===days.length-1?'disabled':''}`)}</div></div><div class="date-strip" role="group" aria-label="Filtrar jogos por data"><div class="date-track"><span class="date-indicator" aria-hidden="true"></span>${btn('date','<span>Todos</span><strong>os jogos</strong>',`date-all ${date==='all'?'selected':''}`,`data-date="all" aria-pressed="${date==='all'}"`)}${days.map(({key,count})=>btn('date',`<span class="date-weekday">${fixtureDateLabel(key+'T12:00:00Z',{weekday:'short'}).replace('.','')}</span><strong>${key.slice(-2)}</strong><span class="date-dot" aria-hidden="true"></span>`,`date-day ${date===key?'selected':''}`,`data-date="${key}" aria-pressed="${date===key}" aria-label="${esc(fixtureDateLabel(key+'T12:00:00Z',{weekday:'long',day:'numeric',month:'long',year:'numeric'}))}, ${count} ${count===1?'jogo':'jogos'}"`)).join('')}</div></div></section>`;
}
function selectFixtureDate(value){
  if(value===date)return;
  const previous=date,oldFixtures=$('.fixtures'),running=oldFixtures?.getAnimations().some(animation=>animation.playState==='running');
  const oldStyle=running?getComputedStyle(oldFixtures):null,from=oldStyle?{opacity:oldStyle.opacity,transform:oldStyle.transform}:null;
  date=value;
  const {days,filtered}=fixtureSchedule(),next=document.createElement('template');next.innerHTML=dateSelector(days);
  if($('.fixture-calendar').dataset.days!==next.content.querySelector('.fixture-calendar').dataset.days){
    // A kickoff may remove a day between the last render and this click.
    render();
  }else{
    // Date changes keep the calendar and results containers connected: transitions can retarget.
    for(const button of $('.fixture-calendar').querySelectorAll('button')){
      const replacement=next.content.querySelector(`[data-action="${button.dataset.action}"]${button.dataset.date?'[data-date="'+button.dataset.date+'"]':''}`);
      button.className=replacement.className;button.disabled=replacement.disabled;
      if(replacement.hasAttribute('aria-pressed'))button.setAttribute('aria-pressed',replacement.getAttribute('aria-pressed'));
    }
    $('.calendar-title').textContent=next.content.querySelector('.calendar-title').textContent;
    $('.fixtures-heading .count-badge').textContent=`${filtered.length} jogos`;
    oldFixtures.getAnimations().forEach(animation=>animation.cancel());
    oldFixtures.innerHTML=filtered.length?filtered.map(matchCard).join(''):empty('Sem jogos por aqui','Experimenta outro desporto, data ou pesquisa.');
    positionDateIndicator();
  }
  const calendar=$('.fixture-calendar'),active=calendar?.querySelector(`[data-date="${date}"]`),strip=calendar?.querySelector('.date-strip');
  if(active&&strip){
    const left=active.offsetLeft-(strip.clientWidth-active.offsetWidth)/2;
    strip.scrollTo({left,behavior:document.documentElement.dataset.input==='pointer'&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
    if(document.activeElement.disabled||!document.activeElement.closest('.fixture-calendar'))active.focus({preventScroll:true});
  }
  if(document.documentElement.dataset.input!=='pointer')return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,direction=previous==='all'||value==='all'||value>previous?1:-1;
  $('.fixtures')?.animate([reduce?{opacity:.65}:from||{opacity:.65,transform:`translateX(${direction*8}px)`},{opacity:1,transform:'none'}],{duration:160,easing:getComputedStyle(document.documentElement).getPropertyValue('--ease').trim()});
}
function seasonProgress(){return Math.round(Math.max(0,Math.min(100,(Date.now()-data.group.start)/(data.group.end-data.group.start)*100)));}
function walletCard(){return `<section class="wallet-card"><div class="card-top"><span>${icon('wallet')} A tua carteira</span>${btn('wallet',icon('arrow'),'icon-button','aria-label="Abrir carteira"')}</div><p class="eyebrow">SALDO DISPONÍVEL</p><div class="balance">${money(data.me.cash)}<small>EUR virtual</small></div><div class="wallet-stats"><div><span>Lucro da época</span><strong class="${data.me.profit>=0?'positive':'negative'}">${data.me.profit>=0?'+':''}${money(data.me.profit)}</strong></div><div><span>Em jogo</span><strong>${money(data.me.reserved)}</strong></div></div><div class="season-line"><span>Época ${data.group.season||1}</span><span>${Math.max(0,Math.ceil((data.group.end-Date.now())/86400000))} dias restantes</span></div><progress class="season-progress" aria-label="Tempo decorrido da época" max="100" value="${seasonProgress()}"></progress></section>`;}
function rankingCard(){return `<section class="rail-card"><div class="section-line"><h2>${icon('trophy')} No pódio</h2>${btn('nav',icon('arrow'),'icon-button','data-view="league" aria-label="Ver classificação"')}</div><div class="mini-rank">${data.ranking.slice(0,3).map((u,i)=>`<div><span class="rank-number">0${i+1}</span>${avatar(u)}<span class="rank-person"><strong>${esc(u.name)}</strong><small>${i===0?'Na liderança':i===1?'Na perseguição':'No pódio'}</small></span><strong class="${profitClass(u.profit)}">${u.profit>=0?'+':''}${money(u.profit)}</strong></div>`).join('')}</div>${btn('nav',`Ver classificação ${icon('arrow')}`,'subtle-button full','data-view="league"')}</section>`;}
function friendsCard(){return `<section class="rail-card friends-card"><div class="section-line"><h2>A conversa da Betclica</h2>${icon('chat')}</div><div class="friend-stack">${data.users.filter(u=>!u.deleted).slice(1,5).map(u=>avatar(u)).join('')}<span class="friend-count">${data.users.filter(u=>!u.deleted).length} amigos</span></div><p>${esc(data.messages.at(-1)?.text||'A primeira palavra é tua.')}</p>${btn('nav',`Entrar na conversa ${icon('arrow')}`,'text-button','data-view="chat"')}</section><div class="fair-play">${icon('shield')}<p>Mesmas regras. Mesmas oportunidades.<br>Uma classificação para o grupo todo.</p></div>`;}
function fixtureSchedule(){
  const available=upcomingFixtures(),days=fixtureDays(available.filter(e=>sport==='all'||e.sport===sport));
  if(date!=='all'&&!days.some(day=>day.key===date))date='all';
  const filtered=available.filter(e=>(sport==='all'||e.sport===sport)&&(!query||`${e.home} ${e.away} ${competitionName(e.league)}`.toLowerCase().includes(query.toLowerCase()))&&(date==='all'||fixtureDateKey(e.start)===date));
  return {available,days,filtered};
}
function gamesView(){
  const {available,days,filtered}=fixtureSchedule();
  const feature=available.find(e=>sport==='all'||e.sport===sport);
  return `<div class="page-heading"><div><p class="eyebrow">O TEU LUGAR NO JOGO</p><h1>A próxima jogada é tua<span>.</span></h1><p>Os teus palpites. A tua malta. A mesma Betclica.</p></div><span class="heading-stamp">${icon('shield')}100% virtual</span></div>
  <div class="sport-tabs" aria-label="Desporto">${[['all','globe','Todos'],['football','football','Futebol'],['basketball','basketball','Basquetebol']].map(([key,i,label])=>btn('sport',`${icon(i)}${label}`,`sport-tab ${sport===key?'selected':''}`,`data-sport="${key}" aria-pressed="${sport===key}"`)).join('')}</div>
  ${feature?featureCard(feature):''}
  <div class="mode-selector" aria-label="Modo de aposta">${[['sportsbook','ticket','Desportivas','Odds e múltiplas'],['friends','users','Entre amigos','Frente a frente'],['pools','trophy','Potes','Ganhar em conjunto']].map(([key,i,label,sub])=>btn('mode',`${icon(i)}<span><strong>${label}</strong><small>${sub}</small></span>${mode===key?'<span class="mode-check">'+icon('check')+'</span>':''}`,`mode-button ${mode===key?'selected':''}`,`data-mode="${key}" aria-pressed="${mode===key}"`)).join('')}</div>
  ${mode==='sportsbook'?`<div class="section-line fixtures-heading"><div><h2>Em campo</h2><span class="count-badge" role="status">${filtered.length} jogos</span></div><label class="search-field">${icon('search')}<input id="search" type="search" enterkeyhint="search" aria-label="Pesquisar equipas ou ligas" placeholder="Equipa ou competição" value="${esc(query)}"></label></div>${dateSelector(days)}<div class="fixtures">${filtered.length?filtered.map(matchCard).join(''):empty('Sem jogos por aqui','Experimenta outro desporto, data ou pesquisa.')}</div>`:mode==='friends'?challengesView():poolsView()}
  ${data.promotion&&data.promotion.expires>Date.now()?`<div class="boost-banner"><span class="boost-icon">${icon('bolt')}</span><div><strong>Um boost para a liga inteira.</strong><p>+${data.promotion.percent}% sobre o lucro · uma utilização por amigo · aposta até ${money(data.promotion.cap)}</p></div><span class="offer-tag">${data.boostUsed?'Já utilizado':'Mesma oferta para todos'}</span></div>`:''}`;
}
function featureCard(e){return `<section class="feature-card" data-enter><div class="pitch-art" aria-hidden="true"></div><div class="feature-top"><span class="feature-label"><span class="status-dot"></span>O JOGO DA BETCLICA</span><span class="feature-league">${esc(competitionName(e.league))} ${icon(e.sport)}</span></div><div class="feature-content"><div><p class="feature-kicker">${e.sport==='football'?'90 minutos. Uma rivalidade.':'O próximo grande encontro.'}</p><h2>${esc(e.home)}<span>vs ${esc(e.away)}</span></h2><div class="feature-meta">${icon('calendar')} ${fixtureDateLabel(e.start,{day:'numeric',month:'long'})} <i></i> ${time(e.start)}</div></div><div class="feature-teams"><div class="team-tile ${esc(e.homeColor)}">${teamBadge(e,'home',true)}<small>${esc(e.home)}</small></div><span class="versus-bubble">VS</span><div class="team-tile ${esc(e.awayColor)}">${teamBadge(e,'away',true)}<small>${esc(e.away)}</small></div></div></div><div class="feature-bottom"><div class="feature-people">${data.users.slice(1,4).map(u=>avatar(u,'tiny')).join('')}<span>O encontro é melhor entre amigos.</span></div>${btn('event',`Ver encontro ${icon('arrow')}`,'lime-button',`data-event="${e.id}"`)}</div></section>`;}
function matchCard(e){const refresh=canRefreshQuotes(e)&&stalePrimaryQuotes(e)?btn('event','Atualizar cotações','subtle-button full match-quote-refresh',`data-event="${e.id}" aria-label="Atualizar cotações de ${esc(e.home)} contra ${esc(e.away)}"`):'';return `<article class="match-card"><div class="match-top"><span>${icon(e.sport)}${esc(competitionName(e.league))}</span><span>${time(e.start)} <span class="match-day">${fixtureDateLabel(e.start,{day:'numeric',month:'short'})}</span></span></div><div class="match-body"><div class="match-teams"><div>${teamBadge(e,'home')}<strong>${esc(e.home)}</strong></div><div>${teamBadge(e,'away')}<strong>${esc(e.away)}</strong></div></div><div class="odds-row">${Object.entries(e.outcomes).filter(([key])=>['home','draw','away'].includes(key)).map(([key,value])=>{const selected=legs.some(l=>l.event===e.id&&l.outcome===key);const stale=data.group.end<=Date.now()||!canSelectQuote(e,key);return btn('odd',`<span>${key==='home'?'1':key==='away'?'2':'X'}</span><strong>${odd(value)}</strong>`,`odd-button ${selected?'selected':''}`,`data-event="${e.id}" data-outcome="${key}" aria-label="${esc(outcome(e,key))}, odd ${odd(value)}${quoteNeedsRefresh(e,key)?', última cotação, confirmação automática antes de apostar':''}" aria-pressed="${selected}" ${stale?'disabled title="Apostas indisponíveis: odds antigas ou encontro adiado"':''}`);}).join('')}${btn('event',icon('plus'),'more-markets',`data-event="${e.id}" aria-label="Ver ${esc(e.home)} contra ${esc(e.away)}"`)}</div></div>${refresh}</article>`;}
function canCreate(){return data.group.end>Date.now()&&data.events.some(e=>!e.result&&e.start>Date.now()&&supportsBetting(e));}
function eventName(id){const ev=data.events.find(e=>e.id===id);return ev?`${ev.home} × ${ev.away}`:'Jogo arquivado';}
function pickName(id,key){const ev=data.events.find(e=>e.id===id);return ev?outcome(ev,key):key==='home'?'Equipa 1':key==='away'?'Equipa 2':'Empate';}
function challengeCards(challenges,archived=false){return challenges.slice().sort((a,b)=>b.at-a.at).map(c=>{
  const active=['open','matched'].includes(c.status),mine=c.user===data.user||c.opponent===data.user,payout=c.status==='void'?c.stake:c.winner===data.user?c.stake*2:0;
  const status=c.status==='open'?'À espera de rival':c.status==='matched'?'Desafio aceite':c.status==='void'?(c.cancelled?'Cancelado':c.expired?'Expirado':'Entrada devolvida'):'Liquidado';
  return `<article class="social-bet-card challenge-card" data-status="${esc(c.status)}"><div class="social-bet-person">${avatar(user(c.user))}<div><strong>${esc(user(c.user).name)} desafia a Betclica</strong><small>${esc(c.label)}</small></div><span class="status-pill">${status}</span></div><div class="challenge-terms"><span>${esc(pickName(c.event,c.outcome))}<small>Escolha de ${esc(user(c.user).name)}</small></span><strong>${money(c.stake*2)}<small>Pote total</small></strong></div>${c.opponent?`<p class="muted">${esc(user(c.opponent).name)} · ${esc(pickName(c.event,c.outcome==='home'?'away':'home'))}</p>`:''}${!active?`<p class="settlement-result">${c.winner?'Vencedor: '+esc(user(c.winner).name):'Entradas devolvidas.'}${mine?` · O teu retorno: <strong>${money(payout)}</strong>`:''}</p>`:c.status==='open'&&!archived?(c.user===data.user?btn('cancelChallenge','Cancelar desafio','subtle-button full',`data-id="${c.id}"`):btn('accept',`Aceitar por ${money(c.stake)} ${icon('arrow')}`,'lime-button full',`data-id="${c.id}" ${data.group.end<=Date.now()||!supportsBetting(data.events.find(e=>e.id===c.event))?'disabled title="Entradas indisponíveis neste encontro"':''}`)):'<p class="muted">Entradas reservadas</p>'}</article>`;
}).join('');}
function challengesView(){return `<div class="section-line fixtures-heading"><h2>Um contra um</h2>${btn('newChallenge',`${icon('plus')} Criar desafio`,'subtle-button',canCreate()?'':'disabled')}</div><p class="section-description">A mesma entrada de cada lado. Quem ganha fica com o pote. Empate devolve as entradas.</p>${!canCreate()?'<p class="fine-print">Sem novos desafios: é preciso uma época ativa e um jogo por começar.</p>':''}${challengeCards(activityRecords('challenges'))||empty('O primeiro desafio é teu','Escolhe um jogo e convida a Betclica a apostar do outro lado.')}${activityMore('challenges')}`;}
function poolCards(pools,archived=false){return pools.slice().sort((a,b)=>b.at-a.at).map(p=>{
 const mine=p.entries.find(en=>en.user===data.user),closed=p.status!=='open',locked=p.events.some(id=>(data.events.find(e=>e.id===id)?.start||0)<=Date.now()),payout=mine?(p.status==='void'?mine.stake:p.payments?.[data.user]||0):0;
 return `<article class="social-bet-card pool-card" data-status="${esc(p.status)}"><div class="section-line"><span class="pool-mark">${icon('trophy')}</span><span class="status-pill">${closed?(p.status==='void'?'Entradas devolvidas':'Liquidado'):locked?'A aguardar resultados':p.format==='match'?'Um jogo':'Jornada'}</span></div><h3>${esc(p.title)}</h3><p class="muted">${p.events.map(id=>esc(eventName(id))).join(' · ')}</p><div class="pool-bottom"><div><small>Pote ${closed?'final':'atual'}</small><strong>${money(p.entries.reduce((n,en)=>n+en.stake,0))}</strong></div><span>${p.entries.length} participantes</span>${mine?'<span class="positive">Já participas</span>':!closed&&!locked&&!archived?btn('enterPool',`Participar ${icon('arrow')}`,'lime-button',`data-id="${p.id}" ${data.group.end<=Date.now()||p.events.some(id=>!supportsBetting(data.events.find(e=>e.id===id)))?'disabled title="Entradas indisponíveis neste encontro"':''}`):''}</div>${closed&&mine?`<p class="settlement-result">O teu retorno: <strong>${money(payout)}</strong> · Entrada: ${money(mine.stake)}</p>`:''}<details><summary>Participantes e palpites</summary>${p.entries.map(en=>`<div class="pool-entry"><strong>${esc(user(en.user).name)}${en.user===data.user?' · Tu':''}</strong><span>${money(en.stake)}${closed?' · Retorno '+money(p.status==='void'?en.stake:p.payments?.[en.user]||0):''}</span>${en.picksHidden?'<p class="fine-print">Palpites ocultos até ao início do primeiro jogo.</p>':`<ul>${en.picks.map(pick=>`<li>${esc(eventName(pick.event))}: <strong>${esc(pickName(pick.event,pick.outcome))}</strong></li>`).join('')}</ul>`}</div>`).join('')||'<p class="fine-print">Ainda sem participantes.</p>'}</details></article>`;
}).join('');}
function poolsView(){return `<div class="section-line fixtures-heading"><h2>O pote é de todos</h2>${btn('newPool',`${icon('plus')} Criar pote`,'subtle-button',canCreate()?'':'disabled')}</div><p class="section-description">Um jogo ou uma jornada inteira. Os palpites certos dividem o prémio.</p>${!canCreate()?'<p class="fine-print">Sem novos potes: é preciso uma época ativa e um jogo por começar.</p>':''}${poolCards(activityRecords('pools'))||empty('Há espaço para um novo pote','Cria um pote para o próximo encontro.')}${activityMore('pools')}`;}
function betReceipt(b,archived=false){return `<article class="bet-receipt"><div class="section-line"><span>${icon('ticket')} ${b.legs.length===1?'Simples':'Múltipla · '+b.legs.length+' jogos'}</span><span class="status-pill ${b.status==='won'?'win':''}">${({pending:'Em aberto',won:'Ganha',lost:'Perdida',void:'Devolvida'})[b.status]||esc(b.status)}</span></div>${b.legs.map(l=>`<div class="receipt-leg"><span><strong>${esc(l.selection)}</strong><small>${esc(l.label)}</small>${l.deadline?`<small>Prazo de resultado: ${new Date(l.deadline).toLocaleString('pt-PT')}</small>`:''}</span><strong>${odd(l.odds)}</strong></div>`).join('')}<div class="receipt-totals"><div><small>Entrada</small><strong>${money(b.stake)}</strong></div><div><small>${b.status==='pending'?'Retorno potencial':'Retorno'}</small><strong class="positive">${money(b.status==='pending'?payoutCents(b.stake,b.legs.map(l=>l.odds),b.boostPercent??b.boost):b.payout||0)}</strong></div></div>${archived?'':btn('share',`${icon('send')} Partilhar na conversa`,'subtle-button full',`data-id="${b.id}"`)}</article>`;}
function betsView(){const mine=activityRecords('bets').filter(b=>b.user===data.user);return `<div class="page-heading"><div><p class="eyebrow">CADA PALPITE CONTA</p><h1>As tuas apostas<span>.</span></h1><p>O que está em jogo e o que já ficou para a história.</p></div></div><div class="stats-grid"><div><small>Em jogo</small><strong>${money(data.me.reserved)}</strong></div><div><small>Lucro da época</small><strong class="${profitClass(data.me.profit)}">${signedMoney(data.me.profit)}</strong></div><div><small>Boletins desportivos</small><strong>${mine.length}</strong></div></div><div class="section-line fixtures-heading"><h2>Boletins desportivos</h2>${btn('nav',`Escolher jogos ${icon('arrow')}`,'text-button','data-view="games"')}</div>${mine.length?mine.map(b=>betReceipt(b)).join(''):empty('Ainda não há boletins desportivos','Escolhe uma odd nos jogos para fazer a tua primeira aposta.')}${activityMore('bets')}${challengesView()}${poolsView()}<h2 class="casino-history-heading">Casino · as tuas rondas</h2>${casinoHistory(data.casino?.rounds)}`;}
function archiveView(h){return `<h3 class="market-heading">Os teus boletins desportivos</h3>${h.bets.filter(b=>b.user===data.user).map(b=>betReceipt(b,true)).join('')||'<p class="fine-print">Sem boletins nesta época.</p>'}<h3 class="market-heading">Desafios entre amigos</h3>${challengeCards(h.challenges,true)||'<p class="fine-print">Sem desafios nesta época.</p>'}<h3 class="market-heading">Potes</h3>${poolCards(h.pools,true)||'<p class="fine-print">Sem potes nesta época.</p>'}<h3 class="market-heading">Casino</h3>${casinoHistory(h.casinoRounds)}<h3 class="market-heading">Os teus movimentos</h3>${ledgerRows(h.ledger.filter(l=>l.user===data.user).slice().reverse())||'<p class="fine-print">Sem movimentos.</p>'}`;}
function leagueView(){return `<div class="page-heading"><div><p class="eyebrow">A MALTA TODA NA MESMA LIGA</p><h1>Quem manda na Betclica<span>?</span></h1><p>Classificação por lucro líquido. Todos os modos contam.</p></div></div><section class="champion-card"><div class="laurel">${icon('trophy')}</div>${avatar(data.ranking[0],'large')}<p class="eyebrow">NA LIDERANÇA</p><h2>${esc(data.ranking[0].name)}</h2><strong class="champion-profit ${profitClass(data.ranking[0].profit)}">${signedMoney(data.ranking[0].profit)}</strong><span>Lucro da época${data.group.demo?' · demonstração':''}</span></section><div class="section-line fixtures-heading"><h2>Classificação da época</h2>${btn('rules',`Regras ${icon('info')}`,'text-button')}</div><div class="ranking-list">${data.ranking.map((u,i)=>`<button data-action="member" data-user="${u.id}" class="ranking-row rank-${i+1} ${u.id===data.user?'is-you':''}"><span class="ranking-position">#${i+1}</span>${avatar(u,'large')}<div class="ranking-name"><strong>${esc(u.name)}${u.id===data.user?'<span>Tu</span>':''}</strong><small>${u.title?esc(u.title):i===0?'Líder da Betclica':i===1?'À conquista do topo':i===2?'Lugar no pódio':'A próxima jogada pode mudar tudo'}</small></div><div class="ranking-profit"><strong class="${profitClass(u.profit)}">${u.profit>=0?'+':''}${money(u.profit)}</strong><small>${money(u.cash+u.reserved)} em património</small></div></button>`).join('')}</div><div class="rules-footnote">${icon('info')}Entradas reservadas contam no património. Resgates não contam como lucro.</div>`;}
function chatView(){return `<div class="page-heading"><div><p class="eyebrow">O TERCEIRO TEMPO</p><h1>Conversa da Betclica<span>.</span></h1><p>Palpites, boletins e aquela confiança antes do apito.</p></div><div class="friend-stack">${data.users.filter(u=>!u.deleted).slice(0,4).map(u=>avatar(u)).join('')}</div></div><section class="chat-panel"><div class="chat-date">${data.group.demo?'Conversa de demonstração':'Conversa privada da liga'}</div><div class="messages">${(olderMessagePage||data.messagePage)?.hasMore?btn('olderMessages','Carregar mensagens anteriores','subtle-button full'):''}${allMessages().map(m=>{const u=user(m.user),receipt=allReceipts().find(b=>b.id===m.receipt);return `<article class="message ${m.user===data.user?'mine':''}">${avatar(u)}<div class="message-content"><div class="message-meta"><strong>${esc(u.name)}</strong><time>${time(m.at)}</time></div>${m.reply?`<div class="reply-quote">${esc(replyMessage(m.reply)?.text||'Mensagem')}</div>`:''}<div class="message-bubble">${esc(m.text)}${receipt?`<div class="shared-receipt">${icon('ticket')}<strong>${receipt.legs.length} seleção · ${odd(receipt.odds)}</strong><span>${money(receipt.stake)} → ${money(payoutCents(receipt.stake,receipt.legs.map(l=>l.odds),receipt.boostPercent??receipt.boost))}</span></div>`:''}</div><div class="message-actions">${m.removed?'':btn('reply','Responder','text-button',`data-id="${m.id}"`)}${(m.removed?[]:['🔥','👏','😂','💚']).map(emoji=>btn('react',`${emoji}${m.reactions[emoji]?.length?' '+m.reactions[emoji].length:''}`,`reaction ${m.reactions[emoji]?.includes(data.user)?'selected':''}`,`data-id="${m.id}" data-emoji="${emoji}" aria-label="Reagir ${emoji}" aria-pressed="${m.reactions[emoji]?.includes(data.user)||false}"`)).join('')}</div></div></article>`;}).join('')}</div>${reply?`<div class="reply-preview">A responder: ${esc(replyMessage(reply)?.text||'Mensagem')} ${btn('clearReply',icon('close'),'icon-button','aria-label="Cancelar resposta"')}</div>`:''}<form id="chat-form" class="chat-composer"><label class="sr-only" for="chat-input">Mensagem para o grupo</label><input id="chat-input" enterkeyhint="send" name="text" maxlength="2000" required placeholder="O que diz a Betclica?" autocomplete="off"><button class="lime-button" aria-label="Enviar mensagem">${icon('send')}</button></form><div class="chat-error" role="alert"></div></section>`;}
const empty=(title,description)=>`<div class="empty-state">${icon('ticket')}<h3>${title}</h3><p>${description}</p></div>`;
function modal(title,html){delete sheet.dataset.surface;clearTimeout(sheetCleanup);const open=sheet.open,changed=sheet.dataset.title!==title;sheet.dataset.title=title;if(!open){const element=document.activeElement;sheetOpener={element,selector:element?.dataset.action?'.'+CSS.escape(element.classList[0])+Object.entries(element.dataset).map(([key,value])=>'[data-'+key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())+'="'+CSS.escape(value)+'"]').join(''):null};}sheet.innerHTML=`<div class="sheet-heading"><h2 id="sheet-title" tabindex="-1">${title}</h2>${btn('close',icon('close'),'icon-button','aria-label="Fechar"')}</div><div class="sheet-content" ${open&&changed?'data-enter':''}>${html}</div><p class="form-error" role="alert"></p>`;if(open)$('#sheet-title').focus({preventScroll:true});else sheet.showModal();}
function euroInput(name='stake',value='20'){return `<label class="field">Valor da entrada (€ virtuais)<span class="money-input"><input name="${name}" inputmode="decimal" value="${value}" required pattern="[0-9]+([,.][0-9]{1,2})?" aria-label="Valor em euros virtuais"><span>EUR</span></span></label>`;}
function cents(value){const v=String(value||'').trim().replace(',','.');if(!/^\d+(\.\d{1,2})?$/.test(v))throw new Error('Introduz euros com até duas casas decimais.');const n=Math.round(Number(v)*100);if(!Number.isSafeInteger(n)||n<=0)throw new Error('Introduz um valor superior a zero.');return n;}
function eventOptions(){return upcomingFixtures().map(e=>`<option value="${e.id}">${esc(e.home)} × ${esc(e.away)}</option>`).join('');}
function pickSelect(e,name){return `<label class="field">${esc(e.home)} × ${esc(e.away)}<select name="${name}">${Object.keys(e.outcomes).filter(k=>['home','away','draw'].includes(k)).map(key=>`<option value="${key}">${esc(outcome(e,key))}</option>`).join('')}</select></label>`;}
function showSlip(){const saved=sheet.querySelector('#bet-form'),stake=saved?.querySelector('[name=stake]')?.value,checked=saved?.querySelector('[name=boost]')?.checked;const total=legs.reduce((a,l)=>a*l.odds,1);modal('O teu boletim',`${legs.length?`<form id="bet-form"><p class="section-description">${legs.length===1?'Aposta simples':'Múltipla · todas as seleções têm de ganhar'}</p><p class="fine-print">Usamos as últimas cotações guardadas. A confirmação é automática antes de reservar a entrada; se o preço mudar, pedimos que o revejas.</p><div class="slip-legs">${legs.map(l=>`<div class="slip-leg"><span><strong>${esc(l.selection)}</strong><small>${esc(l.label)}</small>${l.deadline?`<small>Prazo de resultado: ${new Date(l.deadline).toLocaleString('pt-PT')}</small>`:''}</span><b>${odd(l.odds)}</b>${btn('removeLeg',icon('close'),'icon-button',`type="button" data-event="${l.event}" aria-label="Remover ${esc(l.selection)}"`)}</div>`).join('')}</div>${euroInput()}<div class="quick-stakes">${[5,10,20,50].map(n=>btn('quickStake',`${n} €`,'subtle-button',`type="button" data-value="${n}"`)).join('')}</div><label class="boost-toggle"><input name="boost" type="checkbox" ${boost?'checked':''} ${data.boostUsed||!data.promotion||data.promotion.expires<Date.now()?'disabled':''}>${icon('bolt')} +${data.promotion?.percent||0}% no lucro <span>${data.boostUsed?'Utilizado':data.promotion?'Máx. '+money(data.promotion.cap):'Sem boost ativo'}</span></label><dl class="slip-summary"><div><dt>Odd combinada</dt><dd>${odd(total)}</dd></div><div><dt>Retorno potencial</dt><dd class="positive" id="potential">${money(payoutCents(2000,legs.map(l=>l.odds),boost?(data.promotion?.percent||0):false))}</dd></div><div><dt>Saldo disponível</dt><dd>${money(data.me.cash)}</dd></div></dl><button class="lime-button full">Confirmar aposta ${icon('arrow')}</button><p class="fine-print">Euros virtuais. Entrada reservada ao confirmar. Sem resultado em 48 horas após o início previsto, seleção anulada.</p></form>`:empty('Boletim vazio','Seleciona uma odd para começar.')}`);if(stake!==undefined&&legs.length){sheet.querySelector('#bet-form [name=stake]').value=stake;sheet.querySelector('#bet-form [name=boost]').checked=checked;updatePotential();}}
function canRefreshQuotes(e){return !e.demo&&data.config.quoteRefresh&&data.group.end>Date.now()&&e.provider==='propline'&&!e.result&&e.start>Date.now()&&!(e.settlementDeadline&&(e.start>=e.settlementDeadline||Date.now()>=e.settlementDeadline));}
function stalePrimaryQuotes(e){return ['home','draw','away'].some(key=>Object.hasOwn(e.outcomes,key)&&Date.now()-quoteUpdatedAt(e,key)>=900000);}
function showEvent(e,quoteNote=''){
 if(!supportsBetting(e))throw new Error('Este desporto já não aceita novas entradas.');
 e=filterMarketQuotes(e,data.group.demo||data.config.extendedMarkets);
 const players=[...new Map(Object.values(e.marketInfo||{}).filter(m=>m.kind==='player').map(m=>[m.playerId,m])).values()];
 const demo=e.demo?`<details class="demo-settle"><summary>Simular resultado (demonstração)</summary><p>Liquida as apostas deste jogo neste servidor.</p>${Object.keys(e.outcomes).filter(k=>['home','away','draw'].includes(k)).concat('void').map(k=>btn('settle',k==='void'?'Anulado':esc(outcome(e,k)),'subtle-button',`data-event="${e.id}" data-result="${k}"`)).join('')}<form id="demo-result-form"><input type="hidden" name="event" value="${e.id}"><div class="form-columns"><label class="field">Marcador 1<input name="home" type="number" min="0" max="10000" value="1" required></label><label class="field">Marcador 2<input name="away" type="number" min="0" max="10000" value="0" required></label></div>${players.map(p=>`<fieldset class="demo-player"><legend>${esc(p.playerName)}</legend><label class="field"><input type="checkbox" name="played:${p.playerId}" checked> Jogou nos 90 minutos</label><label class="field">Golos<input name="goals:${p.playerId}" type="number" min="0" max="30" value="0" required></label></fieldset>`).join('')}${statResultFields(e)}<button class="lime-button full">Simular com marcador</button></form></details>`:'';
 modal(`${esc(e.home)} × ${esc(e.away)}`,`<div class="event-board-header"><p>${esc(competitionName(e.league))} · ${fixtureDateLabel(e.start,{day:'numeric',month:'short'})} · ${time(e.start)}${e.demo?' · Demonstração':''}</p><div class="event-board-teams"><div>${teamBadge(e,'home',true)}<strong>${esc(e.home)}</strong></div><span>vs</span><div>${teamBadge(e,'away',true)}<strong>${esc(e.away)}</strong></div></div><p>${e.sport==='football'?'90 minutos + compensação':e.sport==='basketball'?'Inclui prolongamento':'Vencedor do encontro'}</p></div>${marketBoard(e,legs)}<details class="market-rules"><summary>Regras e fonte dos mercados</summary><p class="fine-print">${e.demo?'Cotações e jogadores de demonstração.':e.provider==='propline'?`Cotações · ${esc(bookmakerLabel(e.providerBook))} · pré-jogo.`:'Cotações do fornecedor do encontro · pré-jogo.'} Não há preços inventados quando a fonte não tem cobertura. Sem resultado em 48 horas após o início previsto, a seleção é anulada. Uma linha exata devolve a entrada. ${players.length?'Golos individuais: só 90 minutos e compensação, sem autogolos ou desempate. Quem não jogar nos 90 minutos tem a entrada devolvida. A identidade e participação são confirmadas na fonte de resultados.':''} Múltiplas: uma seleção por jogo; combinações do mesmo jogo precisam de uma cotação própria.</p></details>${btn('eventChallenge',`${icon('users')} Desafiar um amigo`,'subtle-button full',`data-event="${e.id}"`)}${demo}`);
 sheet.dataset.surface='markets';
 if(canRefreshQuotes(e)){
  const bar=document.createElement('div');bar.className='event-quote-refresh';bar.innerHTML=`<p class="fine-print" role="status">${esc(quoteNote)}</p>${btn('refreshQuotes','Atualizar cotações','subtle-button',`data-event="${esc(e.id)}"`)}`;
  sheet.querySelector('.market-board').before(bar);
 }
}
async function loadEventQuotes(eventId,context,current,onWaiting,deadline=Date.now()+45000){
 const key=[context.user,context.group,context.season,eventId].join(':');quoteLoads++;
 try{
  if(!quoteRequests.has(key))quoteRequests.set(key,api('/api/feed/quotes',{event:eventId,group:context.group,follow:1},Math.max(1,deadline-Date.now())).finally(()=>quoteRequests.delete(key)));
  let result=await quoteRequests.get(key);if(!current())return;
  if(result.refresh?.status==='busy'){
   onWaiting?.();
   let retried=false,requestId=result.refresh.requestId,finished=result.state.feed.refresh?.finishedAt||0,updated=result.state.feed.updated||0;
   while(current()&&Date.now()<deadline&&result.refresh?.status==='busy'){
    await new Promise(resolve=>setTimeout(resolve,1000));if(!current())return;
    const next=await api('/api/state?group='+encodeURIComponent(context.group)+'&passive=1',undefined,Math.max(1,deadline-Date.now()));if(!current())return;
    const event=next.events.find(e=>e.id===eventId),progress=next.feed.refresh;
    result={...result,state:next};
    if(next.user!==context.user||next.group.season!==context.season||!event||event.result||event.start<=Date.now()){result.refresh={status:'unavailable'};break;}
    if(['home','draw','away'].some(key=>Object.hasOwn(event.outcomes,key)&&Date.now()-quoteUpdatedAt(event,key)<900000)){result.refresh={status:'updated'};break;}
    if(requestId&&progress?.requestId===requestId&&progress?.finishedAt&&progress.outcome){result.refresh=progress.outcome;break;}
    if(progress?.finishedAt>finished||progress&&Date.now()>=progress.expiresAt||!progress&&(next.feed.updated||0)>updated){
     if(retried){result.refresh={status:'unavailable'};break;}
     retried=true;result=await api('/api/feed/quotes',{event:eventId,group:context.group,follow:1},Math.max(1,deadline-Date.now()));requestId=result.refresh?.requestId;finished=result.state.feed.refresh?.finishedAt||0;updated=result.state.feed.updated||0;
    }
   }
   if(result.refresh?.status==='busy')result.refresh={status:'delayed'};
  }
  if(!current())return;
  return result;
 }catch(error){if(Date.now()>=deadline)throw new Error('A atualização está a demorar mais do que o previsto. As seleções continuam guardadas; tenta novamente dentro de instantes.');throw error;}finally{quoteLoads--;}
}
async function updateOpenMarket(event,note=''){
  const active=document.activeElement,scroll=sheet.scrollTop,details=[...sheet.querySelectorAll('details')].map(d=>d.open),category=sheet.querySelector('.market-categories [aria-pressed=true]')?.dataset.category||'all';
  const selector=active?.id?'#'+CSS.escape(active.id):active?.dataset.action?'[data-action="'+CSS.escape(active.dataset.action)+'"]'+['event','outcome','category'].filter(k=>active.dataset[k]).map(k=>'[data-'+k+'="'+CSS.escape(active.dataset[k])+'"]').join(''):null;
  showEvent(event,note);const tab=sheet.querySelector('[data-action=marketCategory][data-category="'+CSS.escape(category)+'"]');if(tab)await action(tab);
  [...sheet.querySelectorAll('details')].forEach((d,i)=>d.open=!!details[i]);sheet.scrollTop=scroll;if(selector){const target=sheet.querySelector(selector);if(target&&!target.disabled)target.focus({preventScroll:true});}
}
async function refreshEventQuotes(eventId){
 const version=++quoteVersion,previous=data,context={user:data.user,group:data.group.id,season:data.group.season};
 const current=()=>version===quoteVersion&&data?.user===context.user&&data?.group.id===context.group&&data?.group.season===context.season&&sheet.open&&sheet.dataset.surface==='markets'&&sheet.querySelector('.market-board')?.dataset.event===eventId;
 const bar=sheet.querySelector('.event-quote-refresh');if(!bar)return;
 bar.querySelector('[role=status]').textContent='A consultar as cotações desta competição…';bar.querySelector('button').setAttribute('aria-disabled','true');sheet.querySelector('.market-board').setAttribute('aria-busy','true');
 try{
  const result=await loadEventQuotes(eventId,context,current,()=>{bar.querySelector('[role=status]').textContent='A aguardar as cotações da atualização em curso…';});if(!result||!current())return;
  if(data!==previous||busy){bar.querySelector('[role=status]').textContent='Os dados da liga mudaram. Volta a consultar as cotações.';bar.querySelector('button').removeAttribute('aria-disabled');sheet.querySelector('.market-board').removeAttribute('aria-busy');return;}
  receiveState(result.state);render();if(data.group.season!==context.season){sheet.close();return;}
  const event=data.events.find(e=>e.id===eventId);if(!event){sheet.close();return;}
  const retry=result.refresh?.retryAt?' Podes tentar de novo às '+time(result.refresh.retryAt)+'.':'';
  const note=({updated:'Consulta concluída. Os preços guardados são confirmados automaticamente ao apostar.',cooldown:'Esta competição foi consultada há pouco.',budget:'O limite de consultas deste período foi atingido.',inactive:'Esta competição não tem mercados ativos na fonte.',unconfirmed:'A fonte ainda não confirmou a disponibilidade desta competição.',busy:'Já está a decorrer uma atualização. Tenta novamente dentro de instantes.',delayed:'A atualização está a demorar mais do que o previsto. Tenta novamente dentro de instantes.',unavailable:'A fonte ainda não confirmou novos preços. Podes preparar o boletim com as últimas cotações.'})[result.refresh?.status]||'Não há novas cotações disponíveis.';
  await updateOpenMarket(event,note+retry);
 }catch(error){if(current()){bar.querySelector('[role=status]').textContent=error.message;bar.querySelector('button').removeAttribute('aria-disabled');sheet.querySelector('.market-board')?.removeAttribute('aria-busy');}}
}
async function pollLiveState(){
 if(polling||quoteLoads||busy||!data||document.visibilityState!=='visible')return;
 // The authenticated round channel supplies live updates and settlement.
 if($('#casino-cashout')&&crashChannel.healthy())return;
 const previous=data;polling=true;
 try{
  const passive=view==='league'||(view==='games'&&environment==='casino');
  const next=await api('/api/state?group='+encodeURIComponent(previous.group.id)+(passive?'&passive=1':''));
  if(data!==previous||busy||quoteLoads)return;
  const changed=next.user!==previous.user||next.group.id!==previous.group.id||next.group.season!==previous.group.season;
  // A background refresh during HTTP fallback must leave the active cashout control mounted.
  const round=previous.casino?.running;
  if(!changed&&round&&next.casino?.running?.id===round.id&&$('#casino-cashout'))return;
  const eventId=sheet.open&&sheet.dataset.surface==='markets'?sheet.querySelector('.market-board')?.dataset.event:null;
  receiveState(next);render();
  if(changed){sheet.close();return;}
  if(eventId){const event=data.events.find(e=>e.id===eventId);if(!event||event.result||event.start<=Date.now())sheet.close();else if(!event.demo)await updateOpenMarket(event);}
 }catch(error){if(data===previous&&[400,401].includes(error.status)){sheet.close();await refresh();}else throw error;}finally{polling=false;}
}
async function ensureCommandQuotes(c){
 const picks=c.type==='bet'?c.legs:c.type==='challenge'?[{event:c.event,outcome:c.outcome}]:c.type==='pool'?(c.events||[]).map(event=>({event})):c.type==='accept'?[{event:data.challenges.find(row=>row.id===c.id)?.event}]:c.type==='enter'?(data.pools.find(row=>row.id===c.id)?.events||[]).map(event=>({event})):[];
 if(!picks?.length)return;
 // Recover the original confirmation before repricing an unresolved submission.
 if(pendingOperations()[await commandOperationKey({...c,group:data.group.id,season:data.group.season})])return;
 const context={user:data.user,group:data.group.id,season:data.group.season},origin=sheet.open?sheet.firstElementChild:null;
 const current=()=>data?.user===context.user&&data?.group.id===context.group&&data?.group.season===context.season&&(!origin||sheet.open&&origin.isConnected);
 const pending=new Map(),deadline=Date.now()+45000;
 for(const pick of picks){
  const event=data.events.find(e=>e.id===pick.event),key=pick.outcome||'home';
  if(!event||!canSelectQuote(event,key))throw new Error('Este encontro ou seleção já não está disponível. Remove a seleção e revê o boletim.');
  if(quoteNeedsRefresh(event,key)){
   if(!canRefreshQuotes(event))throw new Error('A última cotação ainda não está confirmada pela fonte. Tenta novamente dentro de instantes.');
   pending.set(event.providerSport,event.id);
  }
 }
 for(const eventId of pending.values()){
  if(Date.now()>=deadline)throw new Error('A confirmação está a demorar. As seleções continuam no boletim; tenta novamente dentro de instantes.');
  const status=sheet.querySelector('.form-error');if(status)status.textContent='A confirmar automaticamente as últimas cotações…';
  const result=await loadEventQuotes(eventId,context,current,undefined,deadline);
  if(!result||!current()||result.state.user!==context.user||result.state.group.id!==context.group||result.state.group.season!==context.season)throw new Error('A confirmação foi interrompida. Revê o boletim antes de tentar novamente.');
  receiveState(result.state);render();
  const retry=result.refresh?.retryAt?' Podes tentar às '+time(result.refresh.retryAt)+'.':'';
  if(picks.some(pick=>{const event=data.events.find(e=>e.id===pick.event);return event&&event.providerSport===data.events.find(e=>e.id===eventId)?.providerSport&&quoteNeedsRefresh(event,pick.outcome||'home');}))throw new Error('A fonte ainda não confirmou estas cotações.'+retry+' As seleções continuam no boletim.');
 }
 if(!current())throw new Error('Os dados da liga mudaram. Revê o boletim.');
 for(const pick of picks){const event=data.events.find(e=>e.id===pick.event);if(!event||!canSelectQuote(event,pick.outcome||'home')||quoteNeedsRefresh(event,pick.outcome||'home'))throw new Error('A seleção já não está disponível. Revê o boletim.');}
 if(c.type==='bet'&&picks.some(pick=>data.events.find(e=>e.id===pick.event).outcomes[pick.outcome]!==pick.odds)){
  legs=legs.map(leg=>({...leg,odds:data.events.find(e=>e.id===leg.event).outcomes[leg.outcome]}));showSlip();
  throw new Error('As cotações mudaram. Revê os novos preços e confirma novamente. A entrada ainda não foi reservada.');
 }
}
function ledgerRows(rows){return rows.map(l=>`<div><span><strong>${esc(l.label)}</strong><small>${new Date(l.at).toLocaleDateString('pt-PT')} · ${time(l.at)}</small></span><strong class="${profitClass(l.amount)}">${signedMoney(l.amount)}</strong></div>`).join('');}
function showWallet(){const rows=[...new Map([...data.ledger,...olderLedger].map(l=>[l.id,l])).values()],page=olderLedgerPage||data.ledgerPage;modal('A tua carteira',`<div class="modal-balance">${money(data.me.cash)}<small>Disponível · EUR virtual</small></div><div class="stats-grid"><div><small>Em jogo</small><strong>${money(data.me.reserved)}</strong></div><div><small>Resgates recebidos</small><strong>${money(data.me.grants)}</strong></div></div>${data.group.demo?btn('results',`${icon('calendar')} Simular resultados`,'subtle-button full'):''}<h3>Movimentos</h3><div class="ledger">${ledgerRows(rows)||'<p class="muted">Ainda não há movimentos nesta época.</p>'}</div>${page?.hasMore?btn('olderLedger','Carregar movimentos anteriores','subtle-button full'):''}<details><summary>Resgate de saldo</summary><p class="fine-print">${data.group.rescueCount} resgates de ${money(data.group.rescueAmount)} por época, se o património for inferior a ${money(data.group.rescueThreshold)}. Recebidos: ${data.me.rescues}. Não contam como lucro.</p>${btn('rescue','Pedir resgate','subtle-button full',data.group.end<=Date.now()?'disabled':'')}</details>`);}
async function action(el){const a=el.dataset.action;
  if(a==='environment'){if(busy)throw new Error('Aguarda a confirmação da ronda.');switchEnvironment(el.dataset.environment);return;}
  if(await casinoAction(a,el,casinoContext()))return;
  if(busy&&['switchGroup','switchProfile','logout','createGroup','nextSeason','joinGroup','deleteAccount','transferHost'].includes(a))throw new Error('Aguarda a confirmação da operação anterior.');
  if(a==='olderActivity'){const type=el.dataset.type,page=olderActivityPages[type]||data.activityPages[type];el.disabled=true;try{const result=await api('/api/activity?group='+encodeURIComponent(data.group.id)+'&type='+type+'&before='+encodeURIComponent(page.before));olderActivity[type]=[...olderActivity[type],...result.records];olderActivityPages[type]=result.activityPage;render();}finally{if(el.isConnected)el.disabled=false;}return;}
  if(a==='reviewOperation'){const pending=pendingOperations();delete pending[el.dataset.key];saveOperations(pending);sheet.querySelector('.form-error').textContent='Confirma os valores, seleções e saldo antes de enviar novamente.';return;}
  if(a==='olderMessages'){const messages=$('.messages'),top=messages.scrollTop,height=messages.scrollHeight;el.disabled=true;try{const page=await api('/api/messages?group='+encodeURIComponent(data.group.id)+'&before='+encodeURIComponent((olderMessagePage||data.messagePage).before));olderMessages=[...page.messages,...olderMessages];olderContext=[...(page.replyContext||[]),...olderContext];olderReceipts=[...(page.receipts||[]),...olderReceipts];olderMessagePage=page.messagePage;render();$('.messages').scrollTop=top+$('.messages').scrollHeight-height;}finally{if(el.isConnected)el.disabled=false;}return;}
  if(a==='olderLedger'){const list=$('.ledger'),top=list.scrollTop;el.disabled=true;try{const page=await api('/api/ledger?group='+encodeURIComponent(data.group.id)+'&before='+encodeURIComponent((olderLedgerPage||data.ledgerPage).before));olderLedger=[...olderLedger,...page.ledger];olderLedgerPage=page.ledgerPage;showWallet();$('.ledger').scrollTop=top;}finally{if(el.isConnected)el.disabled=false;}return;}
  if(await accountAction(a,el,accountContext()))return;
  if(a==='nav'){view=el.dataset.view;render();window.scrollTo({top:0,behavior:'instant'});$('#main').focus({preventScroll:true});return;}
  if(a==='sport'){sport=el.dataset.sport;date='all';render();return;}
  if(a==='mode'){mode=el.dataset.mode;render();return;}
  if(a==='date'){selectFixtureDate(el.dataset.date);return;}
  if(a==='datePrevious'||a==='dateNext'){
    const dates=[...$('.date-strip').querySelectorAll('.date-day')].map(button=>button.dataset.date),index=dates.indexOf(date),next=dates[index+(a==='dateNext'?1:-1)];
    if(next)selectFixtureDate(next);return;
  }
  if(a==='close'){sheet.close();return;}
  if(a==='odd'){
    const e=data.events.find(e=>e.id===el.dataset.event),key=el.dataset.outcome;
    const old=legs.find(l=>l.event===e.id);legs=legs.filter(l=>l.event!==e.id);if(old?.outcome!==key)legs.push({event:e.id,outcome:key,odds:e.outcomes[key],label:`${e.home} × ${e.away}`,selection:outcome(e,key),deadline:e.demo?null:e.settlementDeadline||e.start+48*3600000});render();if(sheet.open){const board=sheet.querySelector('.market-board');if(board){syncMarketBoard(board,legs);board.querySelector('.board-feedback').textContent=old&&old.outcome!==key?'A seleção anterior deste jogo foi substituída.':old?'Seleção removida.':'Seleção adicionada ao boletim.';}else showSlip();}return;
  }
  if(a==='slip'){showSlip();return;}
  if(a==='removeLeg'){legs=legs.filter(l=>l.event!==el.dataset.event);render();showSlip();return;}
  if(a==='quickStake'){sheet.querySelector('[name=stake]').value=el.dataset.value;updatePotential();return;}
  if(a==='event'){++quoteVersion;const event=data.events.find(e=>e.id===el.dataset.event);showEvent(event);if(canRefreshQuotes(event)&&stalePrimaryQuotes(event))await refreshEventQuotes(event.id);return;}
  if(a==='refreshQuotes'){if(el.getAttribute('aria-disabled')!=='true')await refreshEventQuotes(el.dataset.event);return;}
  if(a==='marketCategory'){
    const board=sheet.querySelector('.market-board'),event=filterMarketQuotes(data.events.find(e=>e.id===board.dataset.event),data.group.demo||data.config.extendedMarkets);
    for(const button of board.querySelectorAll('.market-categories button')){const selected=button===el;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',selected);}
    board.querySelector('.market-panel').innerHTML=marketContent(event,legs,el.dataset.category);return;
  }
  if(a==='eventChallenge'||a==='newChallenge'){
    if(!canCreate())throw new Error('Não há jogos disponíveis numa época ativa.');
    modal('Desafiar a Betclica',`<form id="challenge-form"><label class="field">Encontro<select name="event">${eventOptions()}</select></label><label class="field">A tua escolha<select name="outcome"><option value="home">Equipa 1</option><option value="away">Equipa 2</option></select></label>${euroInput()}<p class="fine-print">O teu rival aposta na outra equipa. Empate ou anulação devolve ambas as entradas. A tua entrada fica reservada enquanto aguardas rival.</p><button class="lime-button full">Criar desafio ${icon('arrow')}</button></form>`);if(el.dataset.event)sheet.querySelector('[name=event]').value=el.dataset.event;return;
  }
  if(a==='accept'){const c=data.challenges.find(c=>c.id===el.dataset.id);modal('Aceitar desafio',`<p>${esc(c.label)}</p><p>Entrada: <strong>${money(c.stake)}</strong> · Pote: <strong>${money(c.stake*2)}</strong></p><p class="fine-print">Apostas na equipa oposta à de ${esc(user(c.user).name)}. Empate devolve a entrada.</p>${btn('confirmAccept','Confirmar entrada','lime-button full',`data-id="${c.id}"`)}`);return;}
  if(a==='confirmAccept'){await command({type:'accept',id:el.dataset.id});sheet.close();notify('Desafio aceite. Entradas reservadas.');return;}
  if(a==='cancelChallenge'){await command({type:'cancelChallenge',id:el.dataset.id});notify('Desafio cancelado. Entrada devolvida.');return;}
  if(a==='newPool'){if(!canCreate())throw new Error('Não há jogos disponíveis numa época ativa.');modal('Criar um pote',`<form id="pool-form"><label class="field">Nome do pote<input name="title" required minlength="3" maxlength="80" placeholder="O pote da jornada"></label><label class="field">Formato<select name="format"><option value="match">Um jogo · prémio proporcional</option><option value="matchday">Jornada · melhor boletim</option></select></label><fieldset class="pool-event-options"><legend>Jogos (um no pote simples)</legend>${upcomingFixtures().map(e=>`<label><input type="checkbox" name="events" value="${e.id}">${esc(e.home)} × ${esc(e.away)}</label>`).join('')}</fieldset>${euroInput('entry','10')}<p class="fine-print">Jornada: entrada igual, um acerto por jogo, empates dividem o prémio. Pote simples: valor livre e prémio proporcional às entradas vencedoras. Sem vencedores, devolvemos as entradas.</p><button class="lime-button full">Criar pote</button></form>`);return;}
  if(a==='enterPool'){const p=data.pools.find(p=>p.id===el.dataset.id);modal(esc(p.title),`<form id="enter-form" data-id="${p.id}">${p.events.map(id=>pickSelect(data.events.find(e=>e.id===id),id)).join('')}${p.format==='match'?euroInput():`<p>Entrada fixa: <strong>${money(p.entry)}</strong></p>`}<p class="fine-print">O prémio depende das entradas finais. Apostas no pote fecham quando começar o primeiro jogo.</p><button class="lime-button full">Confirmar participação</button></form>`);return;}
  if(a==='share'){await command({type:'message',receipt:el.dataset.id,text:'O meu palpite está feito. Quem acompanha?'});view='chat';render();notify('Boletim partilhado na conversa.');return;}
  if(a==='reply'){reply=el.dataset.id;render();$('#chat-input').focus();return;}
  if(a==='clearReply'){reply=null;render();return;}
  if(a==='react'){await command({type:'react',id:el.dataset.id,emoji:el.dataset.emoji});return;}
  if(a==='wallet'){showWallet();return;}
  if(a==='rescue'){await command({type:'rescue'});sheet.close();notify('Resgate adicionado à carteira.');return;}
  if(a==='vote'){await command({type:'vote',id:el.dataset.id});sheet.close();notify('Aprovação registada.');return;}
  if(a==='switchProfile'){await api('/api/profile',{user:el.dataset.user});legs=[];boost=false;reply=null;await refresh().catch(async()=>{data=await api('/api/state?group=g1');render();});sheet.close();return;}
  if(a==='switchGroup'){data=await api('/api/state?group='+encodeURIComponent(el.dataset.group));resetGroupUi();render();sheet.close();return;}
  if(a==='results'){if(!data.group.demo)throw new Error('A simulação só está disponível na demonstração.');modal('Simular resultados',`<p class="section-description">Só jogos de demonstração. Podes liquidar jogos iniciados e atualizar todas as carteiras.</p><div class="profile-list">${data.events.filter(e=>!e.result&&supportsBetting(e)).map(e=>btn('event',`<span><strong>${esc(e.home)} × ${esc(e.away)}</strong><small>${esc(competitionName(e.league))} · ${time(e.start)}</small></span>${icon('arrow')}`,'profile-option',`data-event="${e.id}"`)).join('')||'<p>Todos os jogos estão liquidados.</p>'}</div>`);return;}
  if(a==='activity'){modal('As tuas apostas recentes',`<div class="ledger">${activityRecords('bets').slice(0,10).map(b=>`<div>${avatar(user(b.user))}<span><strong>${esc(user(b.user).name)} fez uma aposta</strong><small>${money(b.stake)} · odd ${odd(b.odds)}</small></span></div>`).join('')||'<p>Ainda sem apostas desportivas tuas nesta liga.</p>'}</div>`);return;}
  if(a==='settle'){await api('/api/demo/settle',{event:el.dataset.event,result:el.dataset.result});legs=legs.filter(l=>l.event!==el.dataset.event);sheet.close();await refresh();notify('Resultado simulado. Carteiras e classificação atualizadas.');return;}
}
function updatePotential(){const form=$('#bet-form');if(!form)return;try{const stake=cents(form.elements.stake.value);const odds=legs.reduce((a,l)=>a*l.odds,1);boost=form.elements.boost.checked;$('#potential').textContent=money(payoutCents(stake,legs.map(l=>l.odds),boost?(data.promotion?.percent||0):false));}catch{$('#potential').textContent='—';}}
document.addEventListener('click',async e=>{if(e.detail===0){releasePress();document.documentElement.dataset.input='keyboard';}const el=e.target.closest('[data-action]');if(!el)return;const loading=['confirmAccept','cancelChallenge','rescue','vote','react','share','settle','enterDemo','syncFeed','rotateInvite','olderMessages','olderLedger','olderActivity','archive','exportAccount'].includes(el.dataset.action);if(loading){el.disabled=true;el.setAttribute('aria-busy','true');}try{await action(el);}catch(error){showError(error);}finally{if(loading&&el.isConnected){el.disabled=false;el.removeAttribute('aria-busy');}}});
document.addEventListener('click',e=>{if(!e.target.closest('[data-action=casinoCashout]'))return;cashoutInputAt=performance.now();const delay=cashoutInputAt-e.timeStamp;if(delay>=0&&delay<60000)crashMetrics.record('input_delay',delay);},{capture:true});
document.addEventListener('input',e=>{casinoInput(e,casinoContext());if(e.target.id==='chat-input')drafts[`${data.group.id}:${data.user}`]=e.target.value;if(e.target.id==='search'){query=e.target.value;const start=e.target.selectionStart;render();const input=$('#search');input.focus();input.setSelectionRange(start,start);}if(e.target.closest('#bet-form'))updatePotential();});
document.addEventListener('change',e=>{casinoInput(e,casinoContext());if(e.target.matches('#correction-form [name=event]'))accountAction('correctionPlayers',null,accountContext()).catch(showError);if(e.target.closest('#bet-form'))updatePotential();});
document.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;const form=e.target,f=new FormData(form);const submit=form.querySelector('button:not([type=button])');if(submit){submit.disabled=true;submit.setAttribute('aria-busy','true');}
  const moneyForm=['bet-form','challenge-form','pool-form','enter-form'].includes(form.id);if(moneyForm)form.inert=true;
  try {
    if(await casinoForm(form,casinoContext()))return;
    if(await accountForm(form,f,accountContext()))return;
    if(form.id==='demo-result-form'){const event=f.get('event');const home=Number(f.get('home')),away=Number(f.get('away')),players=Object.fromEntries([...f.keys()].filter(k=>k.startsWith('goals:')).map(k=>{const id=k.slice(6),appeared=f.has('played:'+id);return [id,{appeared,goals:appeared?Number(f.get(k)):0}];}));await api('/api/demo/settle',{event,result:{winner:home>away?'home':home<away?'away':'draw',home,away,...Object.keys(players).length?{players}:{},...readStatResult(f)}});sheet.close();await refresh();notify('Marcador simulado e apostas liquidadas.');return;}
    if(form.id==='bet-form'){await command({type:'bet',stake:cents(f.get('stake')),legs:legs.map(({event,outcome,odds})=>({event,outcome,odds,marketVersion:1})),boost:f.has('boost')});legs=[];boost=false;sheet.close();view='bets';render();notify('Aposta confirmada. Boa sorte, Betclica.');}
    if(form.id==='challenge-form'){await command({type:'challenge',event:f.get('event'),outcome:f.get('outcome'),stake:cents(f.get('stake'))});sheet.close();mode='friends';view='games';render();notify('Desafio criado. Quem aceita?');}
    if(form.id==='pool-form'){await command({type:'pool',title:f.get('title'),format:f.get('format'),entry:cents(f.get('entry')),events:f.getAll('events')});sheet.close();mode='pools';view='games';render();notify('Pote criado. Já podes participar.');}
    if(form.id==='enter-form'){const p=data.pools.find(p=>p.id===form.dataset.id);await command({type:'enter',id:p.id,stake:p.format==='match'?cents(f.get('stake')):p.entry,picks:p.events.map(event=>({event,outcome:f.get(event)}))});sheet.close();notify('Entrada reservada. Estás no pote.');}
    if(form.id==='chat-form'){const text=f.get('text');await command({type:'message',text,reply});if(drafts[`${data.group.id}:${data.user}`]===text)delete drafts[`${data.group.id}:${data.user}`];reply=null;render();$('#chat-input')?.focus();$('.messages')?.scrollTo(0,999999);}
    if(form.id==='rules-form'){await command({type:'propose',changes:{rescueCount:Number(f.get('count')),rescueAmount:cents(f.get('amount')),rescueThreshold:cents(f.get('threshold'))}});sheet.close();notify('Proposta enviada para votação.');}
  }catch(error){showError(error);}finally{if(moneyForm)form.inert=false;if(submit){submit.disabled=false;submit.removeAttribute('aria-busy');}}
});
sheet.addEventListener('click',e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close();}});
sheet.addEventListener('close',()=>{if(sheet.open)return;clearTimeout(sheetCleanup);const duration=parseFloat(getComputedStyle(sheet).getPropertyValue('--sheet-duration'))||0;sheetCleanup=setTimeout(()=>{if(!sheet.open){sheet.replaceChildren();delete sheet.dataset.title;}},duration);const target=sheetOpener?.element?.isConnected?sheetOpener.element:sheetOpener?.selector?$(sheetOpener.selector):null;(target?.getClientRects().length?target:$('#main'))?.focus({preventScroll:true});sheetOpener=null;});
refresh().catch(error=>{$('#app').innerHTML=`<main id="main" tabindex="-1" class="loading"><h1>Não foi possível abrir a Betclica</h1><p>${esc(error.message)}</p><a href="/">Tentar novamente</a></main>`;});
setInterval(()=>pollLiveState().catch(()=>{}),15000);
