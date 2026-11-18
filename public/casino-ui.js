import {CASINO_GAMES,CRASH_TARGETS,PLINKO_PAY,SLOT_PAY,WHEEL_PAY,RED_NUMBERS,casinoSettings} from './casino-rules.js';
import {newClientSeed,verifyCasinoRound} from './casino-verify.js';
import {crashSettings,crashMultiplier,CRASH_VERSION,CRASH_VERSIONS} from './crash-rules.js';
import {casinoSymbol as symbol,dicePips,mountCasinoMotion,casinoMotionDuration,crashScene,crashContinuation} from './casino-motion.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const euros=new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'});
const money=n=>euros.format(n/100),mult=n=>new Intl.NumberFormat('pt-PT',{maximumFractionDigits:3}).format(n)+'×';
const crashNumber=new Intl.NumberFormat('pt-PT',{minimumFractionDigits:2,maximumFractionDigits:2}),crashLabel=n=>crashNumber.format(n/100)+'×';
const knownProofs=new Map();
let catalogScroll=0;
let scope=Symbol(),scopeKey='',gameId=null,category='Todos',search='',stake='2',settings={},phase='idle',result=null,proof=null,message='';
let live=null,liveClock=null,settlementTrack=null,liveShown=null,cashoutAt=null,continuation=null,liveTimer=0,liveFrame=0,livePolling=false,motion=null,motionStop=null,liveChannelStop=null;
let motionMedia=null,mountedContext=null;
const pendingKey=d=>`betclica-casino:${d.user}:${d.group.id}`;
function pending(d){try{return JSON.parse(sessionStorage.getItem(pendingKey(d))||'null');}catch{throw new Error('Permite o armazenamento desta sessão para recuperar rondas em segurança.');}}
function savePending(d,value){if(value)sessionStorage.setItem(pendingKey(d),JSON.stringify(value));else sessionStorage.removeItem(pendingKey(d));}
export function resetCasino(){liveChannelStop?.();liveChannelStop=null;scope=Symbol();scopeKey='';gameId=null;phase='idle';result=null;proof=null;message='';settings={};stake='2';live=null;liveClock=null;settlementTrack=null;liveShown=null;cashoutAt=null;continuation=null;clearTimeout(liveTimer);cancelAnimationFrame(liveFrame);liveTimer=0;livePolling=false;motionStop?.();motionStop=null;if(motion){clearTimeout(motion.timer);motion.resolve();motion=null;}knownProofs.clear();}
function ensureScope(d){const key=[d.user,d.group.id,d.group.season].join(':');if(scopeKey!==key){resetCasino();scopeKey=key;}}
const game=id=>CASINO_GAMES.find(g=>g.id===id);
const searchText=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-PT').trim();
const svg=(body,cls='')=>`<svg class="casino-art ${cls}" viewBox="0 0 320 200" fill="none" aria-hidden="true">${body}</svg>`;
export function casinoArt(id,r,view){
 const o=r?.outcome;
 if(id==='crash'){
  const stopped=CRASH_VERSIONS.includes(r?.version),value=view?.value??(r?.reason==='crash'?o.point:r?.cashout),scene=stopped?crashScene(r.startedAt,view?.now??r.finishedAt,value,r.version,view?r.finishedAt:undefined):{path:'M24 173 L24 173',x:24,y:173},crashed=view?.crashed??(stopped&&r.reason==='crash');
  return svg(`<path d="M24 25v148h275M24 124h275M24 75h275" stroke="currentColor" opacity=".12"/><path class="crash-curve" d="${scene.path}" stroke="currentColor" stroke-width="4"/><g class="crash-marker" transform="translate(${scene.x} ${scene.y})"><circle r="6" fill="currentColor"/><circle class="crash-ring" r="12" stroke="currentColor" opacity=".3"/>${crashed?'<path d="m-8-8 16 16M8-8-8 8" stroke="currentColor" stroke-width="3"/>':''}</g><g class="crash-cashout-marker" visibility="${scene.cashout?'visible':'hidden'}" transform="translate(${scene.cashout?.join(' ')||'0 0'})"><path d="M0 0v24" stroke="currentColor" stroke-dasharray="2 3"/><circle r="5" fill="var(--casino-surface)" stroke="currentColor" stroke-width="2"/></g><text x="160" y="105" text-anchor="middle" fill="currentColor" class="casino-svg-number crash-multiplier">${stopped?crashLabel(value):o?crashLabel(o.point):'0,00×'}</text>`,'art-crash');
 }
 if(id==='plinko'){
  let pegs='';for(let row=0;row<8;row++)for(let col=0;col<=row;col++)pegs+=`<circle class="plinko-peg" data-row="${row}" data-col="${col}" cx="${160+(col-row/2)*23}" cy="${25+row*18}" r="3" fill="currentColor" opacity=".45"/>`;
  const bucket=o?.bucket??4;return svg(pegs+`<circle class="plinko-ball" cx="${160+(bucket-4)*23}" cy="176" r="7" fill="currentColor"/>`+PLINKO_PAY.map((v,i)=>`<rect x="${49+i*25}" y="187" width="22" height="8" rx="2" fill="currentColor" opacity="${i===bucket?1:.25}"/>`).join(''),'art-plinko');
 }
 if(id==='slots')return svg([0,1,2].map((i)=>`<defs><clipPath id="slot-window-${i}"><rect x="${23+i*95}" y="44" width="84" height="112" rx="12"/></clipPath></defs><rect x="${23+i*95}" y="44" width="84" height="112" rx="12" stroke="currentColor" opacity=".5"/><g clip-path="url(#slot-window-${i})"><g transform="translate(${65+i*95} 100)"><g class="slot-strip">${symbol(o?.reels[i]??[0,2,3][i],0,0,48)}</g></g></g>`).join('')+`<path d="M17 100h286" stroke="currentColor" opacity=".13"/>`,'art-slots');
 if(id==='roulette'||id==='wheel'){
  const order=id==='roulette'?[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]:Array.from({length:12},(_,i)=>i),count=order.length;
  const drawn=id==='roulette'?o?.number:o?.sector,index=drawn===undefined?0:order.indexOf(drawn),rotation=drawn===undefined?0:-(index+.5)*360/count;
  const sectors=order.map((n,i)=>{const angle=(i+.5)*2*Math.PI/count,fill=id==='roulette'?(n===0?'#2d694d':RED_NUMBERS.includes(n)?'#9c393b':'#181d16'):WHEEL_PAY[n]===0?'#22271d':'var(--casino-ink)';return `<g transform="rotate(${i*360/count})"><path d="M0 0 0-86 A86 86 0 0 1 ${Math.sin(2*Math.PI/count)*86} ${-Math.cos(2*Math.PI/count)*86}Z" fill="${fill}" fill-opacity="${id==='wheel'&&WHEEL_PAY[n]!==0?.4:1}" stroke="${i===index&&drawn!==undefined?'#f0f3e9':'#657052'}" stroke-width="${i===index&&drawn!==undefined?2:1}"/><text x="${Math.sin(Math.PI/count)*67}" y="${-Math.cos(Math.PI/count)*67+3}" text-anchor="middle" fill="#f0f3e9" font-size="${id==='roulette'?8:11}">${id==='roulette'?n:mult(WHEEL_PAY[n])}</text></g>`;}).join('');
  return svg(`<g class="casino-wheel" data-rotation="${rotation}" data-outcome="${drawn??''}" transform="translate(160 100) rotate(${rotation})">${sectors}</g>${id==='roulette'?'<g class="roulette-ball-track" transform="translate(160 100)"><circle cy="-78" r="3" fill="#fff7dc"/></g>':''}<g transform="translate(160 100)"><circle r="34" fill="var(--casino-surface)" stroke="currentColor"/><text y="12" text-anchor="middle" fill="currentColor" class="casino-svg-number">${o?(id==='wheel'?mult(WHEEL_PAY[drawn]):drawn):'·'}</text></g><path d="m154 5 6 13 6-13" fill="#f0f3e9"/>`,'art-wheel');
 }
 if(id==='coin')return `<div class="casino-art coin-scene" aria-hidden="true"><div class="casino-coin" data-side="${o?.side||'heads'}"><div class="coin-face coin-heads">€</div><div class="coin-face coin-tails">B</div></div></div>`;
 if(id==='keno')return svg(Array.from({length:20},(_,i)=>{const x=58+(i%5)*51,y=38+Math.floor(i/5)*38;return `<g class="keno-cell ${o?.draw.includes(i+1)?'keno-drawn':''} ${o?.draw.includes(i+1)&&r.settings?.picks.includes(i+1)?'keno-match':''}" data-number="${i+1}"><rect x="${x-18}" y="${y-15}" width="36" height="32" rx="6" fill="currentColor" fill-opacity=".08"/><text x="${x}" y="${y+7}" text-anchor="middle" fill="currentColor" font-size="17">${i+1}</text></g>`;}).join('')+Array.from({length:5},(_,i)=>`<text class="keno-draw-number" x="${58+i*51}" y="195" text-anchor="middle" fill="currentColor" font-size="15">${o?.draw[i]??'·'}</text>`).join(''),'art-keno');
 if(id==='sicbo')return svg([0,1,2].map(i=>`<g transform="translate(${65+i*95} 100)"><g class="die-motion"><rect x="-34" y="-34" width="68" height="68" rx="12" stroke="currentColor" stroke-width="2"/><g class="dice-pips">${dicePips(o?.dice[i]??[3,5,2][i])}</g></g></g>`).join(''),'art-dice');
 return svg(`<path d="M35 145h250" stroke="currentColor" opacity=".3"/><g transform="translate(160 145)"><circle class="dice-marker" transform="translate(${35+(o?.roll??5000)/10000*250-160} 0)" r="9" fill="currentColor"/></g><text x="160" y="105" text-anchor="middle" fill="currentColor" class="casino-svg-number dice-number">${o?(o.roll/100).toFixed(2):'50,00'}</text>`,'art-dice');
}
function outcomeText(r){const o=r.outcome;return ({crash:()=>CRASH_VERSIONS.includes(r.version)?(r.reason==='crash'?`Quebrou em ${mult(o.point/100)}`:`Levantamento ${r.reason==='auto'?'automático':'manual'} em ${mult(r.cashout/100)}`):`Quebrou em ${mult(o.point/100)} · alvo ${mult(r.settings.target/100)}`,plinko:()=>`Destino ${o.bucket+1} de 9`,slots:()=>o.reels.map(i=>['Cereja','Diamante','Estrela','Sete','Sol'][i]).join(' · '),roulette:()=>`Número ${o.number} · ${o.number===0?'verde':RED_NUMBERS.includes(o.number)?'vermelho':'preto'}`,dice:()=>`Resultado ${(o.roll/100).toFixed(2)}`,coin:()=>o.side==='heads'?'Saiu cara':'Saiu coroa',wheel:()=>`Setor ${o.sector+1} de 12`,keno:()=>`Saíram ${o.draw.join(', ')} · ${o.matches} acertos`,sicbo:()=>`${o.dice.join(' + ')} = ${o.sum}`})[r.game]();}
function rules(id){
 return ({crash:'O multiplicador real começa em 0,00×. Até 1×, levantar devolve menos do que a entrada; a quebra só pode ocorrer a partir de 1,01×. Entra antes do arranque e levanta enquanto o multiplicador sobe, antes da quebra. O servidor regista o instante em que recebe o pedido completo de levantamento; a latência da ligação pode alterar o valor face ao ecrã. Um alvo automático é opcional e funciona mesmo sem ligação. Aos 100× há levantamento automático obrigatório. A partir de 1×, a probabilidade de chegar a n/100 é exatamente 100/n; a cada passo sobrevive-se com probabilidade (n−1)/n. A rapidez não prevê a quebra. As antigas provas v1 mantêm a regra de alvo fixo.',plinko:'Cada um dos oito desvios tem 50% para cada lado, independentemente. Os nove destinos pagam '+PLINKO_PAY.map(n=>mult(n/100)).join(' · ')+'. A animação segue os desvios sorteados.',slots:'Cada rolo escolhe um dos cinco símbolos com igual probabilidade. Três iguais pagam '+SLOT_PAY.map(mult).join(' · ')+', pela ordem dos símbolos. Exatamente dois iguais devolvem 0,5×; três diferentes pagam zero. Uma única linha, sem quase-vitórias fabricadas.',roulette:'Cada número de 0 a 36 tem probabilidade 1/37. Um número exato paga 37×. Cor ou paridade exclui o zero e paga 37/18×. A tabela é diferente da roleta com margem da casa: aqui não existe margem.',dice:'O resultado é um inteiro uniforme de 0 a 9 999, mostrado com duas casas. Ganha se for estritamente inferior ao limite escolhido. Retorno: 100 / limite × entrada.',coin:'Cara e coroa têm a mesma probabilidade: 50%. Acertar paga 2× a entrada.',wheel:'Os 12 setores têm a mesma probabilidade. Pela ordem da roda: '+WHEEL_PAY.map(mult).join(' · ')+'.',keno:'Escolhe três números de 1 a 20. Saem cinco números distintos, sem reposição. Dois acertos pagam 4×; três pagam 54×. Zero ou um acerto paga zero.',sicbo:'Três dados independentes de seis faces. Baixo (soma 3–10) ou alto (11–18) paga 2×. Três iguais paga 36×. Triplos também contam na soma baixo/alto.'})[id];
}
function choices(id){
 const p=settings[id]||(id==='crash'?crashSettings():casinoSettings(id));
 const select=(name,label,items,value)=>`<label class="field">${label}<select id="casino-${name}" name="${name}">${items.map(([v,text])=>`<option value="${v}" ${String(value)===String(v)?'selected':''}>${text}</option>`).join('')}</select></label>`;
 if(id==='crash')return select('auto','Levantamento automático (opcional)',[[0,'Manual · limite de segurança 100×'],...CRASH_TARGETS.map(v=>[v,mult(v/100)])],p.auto);
 if(id==='dice')return select('threshold','Resultado inferior a',[10,25,50,75,90].map(v=>[v,v.toFixed(2)]),p.threshold);
 if(id==='coin')return select('side','A tua escolha',[['heads','Cara'],['tails','Coroa']],p.side);
 if(id==='sicbo')return select('bet','A tua escolha',[['low','Baixo · 3–10'],['high','Alto · 11–18'],['triple','Três iguais']],p.bet);
 if(id==='roulette')return select('bet','A tua escolha',[['red','Vermelho'],['black','Preto'],['even','Par'],['odd','Ímpar'],['number','Número exato']],p.bet)+`<label class="field roulette-number" ${p.bet!=='number'?'hidden':''}>Número<input id="casino-number" name="number" type="number" min="0" max="36" value="${p.number??0}"></label>`;
 if(id==='keno')return `<fieldset class="keno-choices"><legend>Escolhe três números <span class="keno-count">${p.picks.length}/3</span></legend><div>${Array.from({length:20},(_,i)=>`<label><input id="casino-pick-${i+1}" type="checkbox" name="picks" value="${i+1}" ${p.picks.includes(i+1)?'checked':''}><span>${i+1}</span></label>`).join('')}</div></fieldset>`;
 return '';
}
function receipt(round){knownProofs.set(round.id,round);return `<article class="casino-receipt"><div><strong>${esc(game(round.game)?.name||round.game)}</strong><small>${new Date(round.finishedAt).toLocaleString('pt-PT')}</small></div><span>Entrada ${money(round.stake)}</span><strong class="${round.payout>round.stake?'positive':''}">${money(round.payout)} <small>retorno</small></strong><button data-action="casinoProof" data-round="${round.id}" class="subtle-button">Verificar</button></article>`;}
export function casinoHistory(rounds=[]){rounds=rounds.filter(r=>r.status==='settled');return rounds.length?`<div class="casino-history">${rounds.map(receipt).join('')}</div>`:'<p class="fine-print">Ainda não jogaste nesta época.</p>';}
function liveCashout(){return `<button id="casino-cashout" type="button" data-action="casinoCashout" class="lime-button full casino-cashout" aria-label="Pedir levantamento ao servidor" ${phase==='cashing'?'disabled':''}><span>${phase==='cashing'?'A confirmar…':'Levantar agora'}</span><strong aria-hidden="true">${money(live.stake)}</strong></button>`;}
function continuationView(){return crashContinuation(result,continuation.done?Infinity:performance.now()-continuation.local,continuation.from);}
function rankingImpact(round){
 const net=round.payout-round.stake;
 return `<small class="casino-ranking-impact">Lucro na classificação · ${net>0?'+':''}${money(net)}</small>`;
}
function gameStage(g,r){
 const revealing=phase==='revealing',running=!!live&&g.id==='crash',view=continuation&&r&&continuation.id===r.id?continuationView():null;
 const status=view?`<strong class="crash-status">Retorno confirmado · ${money(r.payout)}</strong><output class="crash-live-value" aria-live="off" aria-label="Multiplicador do desfecho">${crashLabel(view.value)}</output><small>Levantaste em ${crashLabel(r.cashout)} · entrada ${money(r.stake)}</small><small>${view.done?view.crashed?'Quebrou em '+crashLabel(view.value):'Limite da ronda · '+crashLabel(view.value):'A ronda continua · o teu retorno já está confirmado.'}</small>`:
  running?`<strong class="crash-status">${phase==='cashing'?'A confirmar o levantamento…':'Ronda em curso · levanta antes da quebra'}</strong><output class="crash-live-value" aria-live="off" aria-label="Multiplicador confirmado">0,00×</output><small>Multiplicador em direto · entrada ${money(live.stake)} · ${live.settings.auto?'automático em '+mult(live.settings.auto/100):'levantamento manual'}</small>`:
  revealing?'<strong>A ronda está a revelar-se…</strong><small>O resultado já está sorteado. A animação não o altera.</small>':
  ['preparing','playing','recovering'].includes(phase)?'<strong>A confirmar a ronda…</strong>':
  r?`<strong>${CRASH_VERSIONS.includes(r.version)&&r.reason==='crash'?'Quebrou · perdeste a entrada':r.payout>r.stake?'Retorno superior à entrada':r.payout===r.stake?'Entrada devolvida':r.payout?'Retorno parcial':'Sem retorno nesta ronda'}</strong><span>${money(r.payout)}</span><small>${esc(outcomeText(r))}</small><small>${CRASH_VERSIONS.includes(r.version)&&r.reason==='crash'?'Entrada perdida':'Entrada'} ${money(r.stake)} · ${mult(r.num/r.den)}</small>`:
  '<strong>A próxima ronda é tua.</strong><span class="casino-stage-note">Escolhe a entrada e joga quando quiseres.</span>';
 return `<div class="casino-stage" data-phase="${phase}" data-game="${g.id}" ${view?.crashed?'data-observed-crash="true"':''} ${CRASH_VERSIONS.includes(r?.version)&&r.reason==='crash'&&phase==='result'?'data-crashed="true"':''}>${casinoArt(g.id,revealing||running?null:r,view)}${g.id==='plinko'?`<ol class="plinko-returns" aria-label="Retorno por destino, da esquerda para a direita">${PLINKO_PAY.map((n,i)=>`<li ${!revealing&&r?.outcome.bucket===i?'data-hit="true"':''}>${mult(n/100)}</li>`).join('')}</ol>`:''}<div class="casino-result" role="status" aria-live="polite">${status}${r&&['result','watching'].includes(phase)?rankingImpact(r):''}</div>${running?liveCashout():''}${phase==='watching'?'<button id="casino-watch-end" type="button" data-action="casinoWatchEnd" class="subtle-button casino-skip">Ver desfecho</button>':''}${revealing?'<button type="button" data-action="casinoSkip" class="subtle-button casino-skip">Revelar agora</button>':''}</div>`;
}
function gameControls(d,g,r,uncertain){
 const running=!!live,busy=['preparing','playing','revealing','recovering','cashing','watching'].includes(phase),blocked=busy||!!uncertain||running;
 return `<form id="casino-form" class="casino-controls"><div class="casino-control-balance"><span>Carteira desta liga</span><strong>${money(d.me.cash)}</strong></div><fieldset ${blocked?'disabled':''}>${choices(g.id)}<label class="field">Entrada em euros virtuais<input id="casino-stake" name="stake" type="text" inputmode="decimal" autocomplete="off" value="${esc(stake)}" aria-describedby="casino-error" required></label><div class="casino-stakes">${[1,2,5,10].map(v=>`<button type="button" data-action="casinoStake" data-stake="${v}" class="subtle-button">${v} €</button>`).join('')}</div><button id="casino-play" type="submit" class="lime-button full" ${blocked||d.group.end<=Date.now()||d.group.closed?'disabled':''}>${running?'Entrada em jogo':uncertain?'Ronda anterior por confirmar':busy?'Ronda em curso…':(g.id==='crash'?'Entrar · ':'Jogar · ')+money(Number(stake.replace(',','.'))*100||0)}</button></fieldset>${running?`<p class="fine-print">O servidor usa o instante em que recebe o pedido completo. Automático e limite de 100× mantêm-se mesmo se fechares a página.</p>`:uncertain?`<p class="fine-print">Ronda pendente: ${esc(game(uncertain.command.game)?.name)} · entrada ${money(uncertain.command.stake)}.</p><button type="button" data-action="casinoRecover" class="lime-button full">Recuperar esta ronda</button>`:''}<p id="casino-error" class="form-error" role="alert">${esc(message)}</p><details class="casino-commit"><summary>Compromisso ${running?'desta':'da próxima'} ronda</summary><code>${esc(live?.commitment||d.casino?.active?.commitment||'A preparar antes do sorteio…')}</code><p>A semente do dispositivo só é criada depois deste compromisso.</p></details><p class="fine-print">${g.id==='crash'?'Começa em 0×. Levantar abaixo de 1× devolve menos do que a entrada. Se quebrar antes de levantares, perdes toda a entrada desta ronda.':'Uma confirmação, uma ronda. Entrada e retorno são registados juntos.'}</p>${r&&phase==='result'?`<button type="button" class="subtle-button full" data-action="casinoProof" data-round="${r.id}">Verificar esta ronda</button>`:''}</form>`;
}
export function casinoView(d){
 ensureScope(d);if(d.casino?.running&&!live){adoptLive(d.casino.running);gameId='crash';phase='live';}
 const uncertain=pending(d),g=game(gameId);
 if(!g){const list=CASINO_GAMES.filter(g=>(category==='Todos'||g.tag===category)&&searchText(`${g.id} ${g.name} ${g.description} ${g.id==='plinko'?'pling':''}`).includes(searchText(search)));
  return `<section class="casino-lounge"><header class="casino-heading"><div><h1 id="casino-lounge-title" tabindex="-1">A sorte também conta.</h1><p>Nove jogos. A mesma carteira. Tudo entra no ranking da tua liga.</p></div><button data-action="casinoFairness" class="subtle-button">Como verificamos a sorte ${'<span aria-hidden="true">↗</span>'}</button></header>${uncertain?'<p class="casino-notice">Tens uma ronda por confirmar. <button data-action="casinoRecover" class="subtle-button">Recuperar ronda</button></p>':''}<div class="casino-catalogue-tools"><div class="casino-categories" role="group" aria-label="Categorias de casino">${['Todos','Clássicos','Instantâneos','Mesa','Multiplicadores'].map(c=>`<button data-action="casinoCategory" data-category="${c}" aria-pressed="${c===category}">${c}</button>`).join('')}</div><label class="casino-search">Procurar jogos<input id="casino-search" type="search" value="${esc(search)}" placeholder="Crash, Plinko, roleta…"></label></div><div class="casino-grid">${list.map(g=>`<button class="casino-cover cover-${g.id} color-${g.color}" data-action="casinoGame" data-game="${g.id}"><span class="cover-art">${casinoArt(g.id)}</span><span class="cover-label"><strong>${g.name}</strong><span>${g.description}</span></span><span class="cover-play" aria-hidden="true">↗</span></button>`).join('')||'<p class="casino-empty">Nenhum jogo encontrado. Tenta outro nome ou categoria.</p>'}</div><footer class="casino-footer"><p>Jogos instantâneos e alvos Crash a partir de 1×: 100% de retorno teórico antes do arredondamento em cêntimos. No Crash, levantar abaixo de 1× devolve menos do que a entrada. Cada ronda é independente.</p><p>Só euros virtuais. Sem depósitos, levantamentos ou prémios convertíveis.</p></footer><section class="casino-recent"><h2>As tuas últimas rondas</h2>${casinoHistory(d.casino?.rounds?.slice(0,10))}</section></section>`;
 }
 const r=result?.game===g.id?result:null;
 const rounds=(d.casino?.rounds||[]).filter(row=>phase!=='revealing'||row.id!==result?.id);
 return `<section class="casino-game-page color-${g.color}"><header class="casino-game-heading"><button data-action="casinoBack" class="subtle-button">← Todos os jogos</button><h1 id="casino-game-title" tabindex="-1">${g.name}</h1><button data-action="casinoFairness" class="subtle-button">Sorte verificável</button></header><div class="casino-game-layout">${gameStage(g,r)}${gameControls(d,g,r,uncertain)}</div><details class="casino-rules"><summary>Probabilidades, retornos e regras</summary><p>${esc(rules(g.id))}</p><p>${g.id==='crash'?'Alvos a partir de 1×: retorno teórico de 100% antes de arredondar ao cêntimo. Levantar abaixo de 1× é um retorno parcial da entrada.':'Retorno teórico de 100% antes de arredondar o retorno final por defeito ao cêntimo.'} Cada ronda é independente. Uma tabela justa não garante lucro numa sessão.</p></details><section class="casino-recent"><h2>Últimas rondas · ${g.name}</h2>${casinoHistory(rounds.filter(r=>r.game===g.id).slice(0,8))}</section></section>`;
}
function readSettings(form,id){const f=new FormData(form);if(id==='crash')return {auto:Number(f.get('auto'))};if(id==='dice')return {threshold:Number(f.get('threshold'))};if(id==='coin')return {side:f.get('side')};if(id==='sicbo')return {bet:f.get('bet')};if(id==='roulette')return {bet:f.get('bet'),...f.get('bet')==='number'?{number:Number(f.get('number'))}:{}};if(id==='keno')return {picks:f.getAll('picks').map(Number)};return {};}
export function casinoInput(event,ctx){
 if(event.target.id==='casino-search'){search=event.target.value;const caret=event.target.selectionStart;ctx.render();const input=document.querySelector('#casino-search');input?.focus({preventScroll:true});input?.setSelectionRange(caret,caret);return;}
 const form=event.target.closest('#casino-form');if(!form)return;
 stake=form.querySelector('[name=stake]').value;
 const submit=form.querySelector('[type=submit]');if(submit&&!submit.disabled){let amount;try{amount=ctx.cents(stake);}catch{}submit.textContent=amount?'Jogar · '+money(amount):'Introduz uma entrada válida';}
 if(gameId==='roulette'&&event.target.name==='bet')form.querySelector('.roulette-number').hidden=event.target.value!=='number';
 if(gameId==='keno')form.querySelector('.keno-count').textContent=new FormData(form).getAll('picks').length+'/3';
 settings[gameId]=readSettings(form,gameId);
}
export async function casinoAction(action,el,ctx){
 if(!action?.startsWith('casino'))return false;const d=ctx.current();ensureScope(d);
 if(['casinoGame','casinoBack','casinoCategory'].includes(action)&&['preparing','playing','revealing','recovering','cashing'].includes(phase))throw new Error('Aguarda a confirmação desta ronda.');
 if(action==='casinoGame'){const key=scope;catalogScroll=window.scrollY;gameId=live?'crash':el.dataset.game;phase=live?'live':'preparing';result=null;continuation=null;message=live&&el.dataset.game!=='crash'?'Termina a ronda Crash antes de entrar noutro jogo.':'';ctx.render();window.scrollTo({top:0,behavior:'instant'});if(!live){try{const prepared=await ctx.command({type:'casinoPrepare'});if(scope!==key)return true;if(prepared.status==='running'){adoptLive(prepared);gameId='crash';}}finally{if(scope===key){phase=live?'live':'idle';ctx.render();}}}document.querySelector('.casino-game-heading h1')?.focus({preventScroll:true});}
 if(action==='casinoBack'){const previous=gameId;gameId=null;message='';ctx.render();(document.querySelector('[data-action=casinoGame][data-game="'+previous+'"]')||document.querySelector('#casino-lounge-title'))?.focus({preventScroll:true});window.scrollTo({top:catalogScroll,behavior:'instant'});}
 if(action==='casinoCategory'){category=el.dataset.category;ctx.render();}
 if(action==='casinoStake'){stake=el.dataset.stake;ctx.render();}
 if(action==='casinoFairness')ctx.modal('A sorte, à vista',`<div class="casino-proof"><p>Usamos um compromisso SHA-256 e sorteios HMAC-SHA256. O servidor compromete uma semente antes de o teu dispositivo gerar outra. Depois da ronda, ambas são reveladas e podes reproduzir o resultado.</p><p>A seleção dos inteiros usa rejeição para evitar enviesamento. A tua identidade, saldo, entrada e resultados anteriores não entram no gerador. Os jogos instantâneos e os alvos Crash a partir de 1× não têm margem da casa antes do arredondamento por defeito ao cêntimo. No novo Crash, o multiplicador começa em 0×: levantar abaixo de 1× devolve menos do que a entrada.</p><p>Este é um sistema verificável de euros virtuais, sem certificação de laboratório de jogo. A verificação demonstra a correspondência do compromisso e do resultado; não é uma promessa de lucro.</p><p>O código e as tabelas são públicos na aplicação. Cada recibo inclui a prova completa.</p></div>`);
 if(action==='casinoProof'){
  proof=knownProofs.get(el.dataset.round)||(d.casino?.rounds||[]).find(r=>r.id===el.dataset.round)||result?.id===el.dataset.round&&result; if(!proof)throw new Error('Esta ronda já não está nesta página. Consulta o histórico da época.');
  ctx.modal('Verificar ronda',`<div class="casino-proof"><p>${esc(game(proof.game)?.name)} · Entrada ${money(proof.stake)} · Retorno ${money(proof.payout)}</p><dl>${[['Ronda',proof.id],['Compromisso antes da jogada',proof.commitment],['Semente do servidor revelada',proof.serverSeed],['Semente do dispositivo',proof.clientSeed],['Versão',proof.version]].map(([k,v])=>`<div><dt>${k}</dt><dd><code>${esc(v)}</code></dd></div>`).join('')}</dl><button class="lime-button full" data-action="casinoVerify">Recalcular e verificar</button><button class="subtle-button full" data-action="casinoDownload">Descarregar prova JSON</button><p class="casino-proof-status" role="status"></p></div>`);
 }
 if(action==='casinoVerify'){const selected=proof,key=scope,valid=await verifyCasinoRound(selected);if(scope!==key||proof!==selected||!ctx.sheet.open||!ctx.sheet.querySelector('.casino-proof-status'))return true;ctx.sheet.querySelector('.casino-proof-status').textContent=valid?'Verificado: compromisso, sorteio e retorno coincidem.':'Falha na verificação. Não foi possível confirmar esta prova.';}
 if(action==='casinoDownload'){const url=URL.createObjectURL(new Blob([JSON.stringify(proof,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='betclica-ronda-'+proof.id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 if(action==='casinoRecover'){if(live){gameId='crash';ctx.render();}else await playCasino(null,ctx);}
 if(action==='casinoCashout')await cashout(ctx);
 if(action==='casinoSkip'&&motion){clearTimeout(motion.timer);motion.resolve();}
 if(action==='casinoWatchEnd'&&continuation){continuation.done=true;phase='result';ctx.render();document.querySelector('#casino-play')?.focus({preventScroll:true});}
 return true;
}
function adoptLive(round) {
 const same=live?.id===round.id;
 if(same&&round.serverNow<=liveClock.server)return;
 const local=performance.now();
 // Spread confirmed time over the expected arrival interval, leaving room for jitter.
 // A slow transport grows the buffer immediately. Several timely samples shrink it.
 const interval=same?Math.max(300,Math.min(1100,(local-liveClock.local)*1.35),liveClock.interval*.9):200;
 const from=same?liveNow(local):Math.min(round.serverNow,Math.max(round.startedAt,round.serverNow-interval));
 liveClock={from,server:round.serverNow,local,interval};
 if(!same){liveShown=null;result=null;continuation=null;}
 live=round;
 stake=String(round.stake/100);settings.crash=round.settings;
}
const staleSampleMs=1500;
function liveNow(local=performance.now()){
 const age=Math.max(0,local-liveClock.local);
 if(age>=staleSampleMs)return liveClock.server;
 const t=age/liveClock.interval;
 // Run linearly through most of the buffer, then ease into the confirmed
 // boundary if the next packet is late. Only a stale connection drains it fully.
 const progress=t<=.65?t:1-.35/(1+(t-.65)/.35);
 return liveClock.from+(liveClock.server-liveClock.from)*progress;
}
function scheduleLive(ctx,delay=250) {
 if(!live||liveTimer||livePolling)return;
 const key=scope;liveTimer=setTimeout(()=>{liveTimer=0;if(scope===key)pollCrash(ctx);},delay);
}
// A settled socket frame can beat the cashout acknowledgement and wallet snapshot.
function observeSettlement(record){
 if(settlementTrack?.record.id===record.id)return settlementTrack;
 const local=performance.now();
 const track={record,from:Math.min(liveShown??liveNow(local),record.finishedAt),local,verified:false};
 settlementTrack=track;
 return track;
}
async function previewSettlement(record){
 const track=observeSettlement(record),round=live;
 if(track.verified)return;
 track.verified=await verifyCasinoRound(track.record,round.commitment,{type:'casinoCrashStart',rulesVersion:round.version,round:round.id,game:'crash',stake:round.stake,settings:round.settings,clientSeed:round.clientSeed});
}
async function finishReceipt(record,ctx,{state,previous,navigate=false,animate=true}={}) {
 const key=scope,d=ctx.current(),saved=pending(d),original=saved?.command||(live?{type:'casinoCrashStart',rulesVersion:live.version,round:live.id,game:'crash',settings:live.settings,clientSeed:live.clientSeed,stake:live.stake}:undefined);
 const track=live?.id===record.id?observeSettlement(record):null;
 if(!await verifyCasinoRound(record,saved?.commitment||live?.commitment||record.commitment,original))throw new Error('A prova da ronda não coincide. Guarda a prova e recupera a ronda.');
 if(scope!==key)return;
 if(state&&ctx.current()===previous)ctx.receive(state);
 if(scope!==key)return;
 continuation=track&&record.reason!=='crash'?{id:record.id,from:track.from,local:track.local,done:false}:null;
 liveChannelStop?.();liveChannelStop=null;savePending(d,null);result=record;live=null;liveClock=null;settlementTrack=null;liveShown=null;cashoutAt=null;clearTimeout(liveTimer);liveTimer=0;cancelAnimationFrame(liveFrame);
 if(navigate)gameId=record.game;
 const duration=animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches?casinoMotionDuration(record.game):0;
 if(duration) {
  await new Promise(resolve=>{motion={record,start:performance.now(),resolve,timer:setTimeout(resolve,duration)};phase='revealing';ctx.render();});
  if(scope!==key)return;motionStop?.();motionStop=null;motion=null;
 }
 phase=continuation&&!continuationView().done?'watching':'result';message=saved&&saved.season!==d.group.season?'Ronda recuperada da época anterior; o saldo atual não foi alterado.':'';ctx.render();
}
async function pollCrash(ctx) {
 if(!live||livePolling)return;
 if(ctx.crashHealthy?.()||(phase==='cashing'&&settlementTrack?.verified)){scheduleLive(ctx);return;}
 const key=scope,previous=ctx.current(),id=live.id;livePolling=true;
 try {
  const response=await ctx.api('/api/casino/round?live=1&group='+encodeURIComponent(previous.group.id)+'&id='+encodeURIComponent(id));
  await receiveLive(response,ctx,key,id,previous);
 } catch(error) {
  if(scope===key&&live){message='Ligação interrompida. O ecrã para no último valor confirmado; a ronda continua no servidor. O levantamento automático mantém-se ativo.';const el=document.querySelector('#casino-error');if(el)el.textContent=message;}
 } finally {if(scope===key){livePolling=false;scheduleLive(ctx);}}
}
async function receiveLive(response,ctx,key,id,previous){
 if(scope!==key||!live||live.id!==id||response.round?.id!==id)return;
 if(response.round.status==='settled'&&phase==='cashing'){await previewSettlement(response.round);return;}
 if(response.round.status==='settled')await finishReceipt(response.round,ctx,{state:response.state,previous,animate:false});
 else if(response.round.status==='running'){adoptLive(response.round);if(message){message='';const error=document.querySelector('#casino-error');if(error)error.textContent='';}}
}
function paintCrash(stage,round,moment,value,reduced,markedAt){
 const label=crashLabel(value);
 for(const selector of ['.crash-multiplier','.crash-live-value']){
  const output=stage.querySelector(selector);if(output.textContent!==label)output.textContent=label;
 }
 if(reduced)return;
 const scene=crashScene(round.startedAt,moment,value,round.version,markedAt);
 stage.querySelector('.crash-curve').setAttribute('d',scene.path);
 stage.querySelector('.crash-marker').setAttribute('transform','translate('+scene.x+' '+scene.y+')');
 const marker=stage.querySelector('.crash-cashout-marker');
 marker.setAttribute('visibility',scene.cashout?'visible':'hidden');
 if(scene.cashout)marker.setAttribute('transform','translate('+scene.cashout.join(' ')+')');
}
export function mountCasino(ctx) {
 mountedContext=ctx;
 if(!motionMedia){motionMedia=matchMedia('(prefers-reduced-motion: reduce)');motionMedia.addEventListener('change',()=>{if(motion&&motionMedia.matches){clearTimeout(motion.timer);motion.resolve();}if(mountedContext.current())mountedContext.render();});}
 motionStop?.();motionStop=null;cancelAnimationFrame(liveFrame);
 const stage=document.querySelector('.casino-stage');
 if(stage&&phase==='revealing'&&motion)motionStop=mountCasinoMotion(stage,motion.record,performance.now()-motion.start);
 if(stage?.dataset.game==='crash'&&phase==='watching'&&continuation){
  const key=scope,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;let last=-1;
  function watch(){
   if(scope!==key||!continuation||phase!=='watching'||!stage.isConnected)return;
   const view=continuationView(),bucket=reduced?Math.floor(performance.now()/250):performance.now();
   if(view.done){phase='result';ctx.render();return;}
   if(bucket!==last){last=bucket;paintCrash(stage,result,view.now,view.value,reduced,result.finishedAt);}
   liveFrame=requestAnimationFrame(watch);
  }
  watch();return;
 }
 if(!live)return;
 if(!liveChannelStop&&ctx.watchCrash){
  const key=scope,id=live.id;
  liveChannelStop=ctx.watchCrash(live,response=>{
   if(scope!==key||live?.id!==id||response.round?.id!==id)return;
   if(response.round.status==='settled'&&phase!=='cashing'){
    previewSettlement(response.round).catch(()=>{}); // The fresh read below verifies again before applying state.
    pollCrash(ctx);
    return;
   }
   receiveLive(response,ctx,key,id,undefined).catch(()=>{
    if(scope===key&&live){message='Não foi possível confirmar o resultado. A recuperar a ronda.';scheduleLive(ctx,0);}
   });
  });
 }
 scheduleLive(ctx);
 if(!stage||stage.dataset.game!=='crash')return;
 const key=scope,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const button=stage.querySelector('.casino-cashout'),cash=button.querySelector('strong');
 const caption=button.querySelector('span'),status=stage.querySelector('.crash-status');
 let nextPaint=0,lastMoment=null,lastQuote=null,lastControl=null;
 function tick() {
  if(scope!==key||!live||!stage.isConnected)return;
  const local=performance.now();
  if(local>=nextPaint) {
   nextPaint=local+(reduced?250:0);
   let moment=liveNow(local);
   if(settlementTrack){
    const {record,from,verified}=settlementTrack,elapsed=local-settlementTrack.local;
    moment=verified?crashContinuation(record,elapsed,from).now:Math.min(record.finishedAt,from+elapsed);
   }
   const value=crashMultiplier(live.startedAt,moment,live.version);
   const waiting=liveClock.server<live.startedAt,confirming=phase==='cashing'||settlementTrack!==null;
   const stale=local-liveClock.local>=staleSampleMs;
   liveShown=moment;
   if(moment!==lastMoment){
    const exit=settlementTrack?.verified&&settlementTrack.record.reason!=='crash'?settlementTrack.record.finishedAt:undefined;
    paintCrash(stage,live,moment,value,reduced,exit);lastMoment=moment;
   }
   const settled=settlementTrack?.verified?settlementTrack.record:null;
   const quote=settled?settled.cashout:cashoutAt===null?value:crashMultiplier(live.startedAt,cashoutAt,live.version);
   if(quote!==lastQuote){cash.textContent=money(Math.floor(live.stake*quote/100));lastQuote=quote;}
   const control=settled?(settled.reason==='crash'?'Ronda terminada':'Levantamento confirmado'):confirming?'A confirmar…':waiting?live.version===3?'A arrancar…':'Cancelar entrada':'Levantar agora';
   if(control!==lastControl){
    lastControl=control;button.disabled=confirming;caption.textContent=control;
    button.setAttribute('aria-disabled',String(confirming||(waiting&&live.version===3)));
    button.setAttribute('aria-label',waiting?'A aguardar o arranque da ronda':'Pedir levantamento ao servidor');
   }
   let statusText=confirming?'A confirmar o resultado…':stale?'À espera do servidor · último valor confirmado':waiting?live.version===3?'A arrancar em 0,00×':'A arrancar em 1,00×':live.version===3&&value<100?'Abaixo de 1×, recebes menos do que apostaste':'Ronda em curso · levanta antes da quebra';
   if(settled)statusText=settled.reason==='crash'?'Quebrou em '+crashLabel(settled.outcome.point):'Levantaste em '+crashLabel(settled.cashout);
   if(status.textContent!==statusText)status.textContent=statusText;
  }
  liveFrame=requestAnimationFrame(tick);
 }
 tick();
}
async function cashout(ctx) {
 if(!live||phase==='cashing'||settlementTrack!==null)return;
 if(live.version===3&&liveClock.server<live.startedAt)return;
 const key=scope;cashoutAt=liveShown??liveNow();phase='cashing';message='';
 try {
  // Start the financial request before any layout/render work on the click path.
  const request=ctx.command({type:'casinoCrashCashout',round:live.id});
  const stage=document.querySelector('.casino-stage'),button=document.querySelector('.casino-cashout');
  if(stage){stage.dataset.phase='cashing';const status=stage.querySelector('.crash-status');if(status)status.textContent='A confirmar o levantamento…';}
  if(button){button.disabled=true;button.setAttribute('aria-disabled','true');button.querySelector('span').textContent='A confirmar…';}
  const record=await request;
  if(scope!==key)return;
  await finishReceipt(record,ctx,{animate:false});
  document.querySelector(phase==='watching'?'#casino-watch-end':'#casino-play')?.focus({preventScroll:true});
 } catch(error) {
  if(scope!==key)return;
  if(!settlementTrack?.verified){settlementTrack=null;cashoutAt=null;}
  phase='live';message=error.message;clearTimeout(liveTimer);liveTimer=0;scheduleLive(ctx,0);ctx.render();
 }
}
async function playCasino(form,ctx){
 const d=ctx.current();ensureScope(d);const key=scope;if(live||['preparing','playing','revealing','recovering','cashing','watching'].includes(phase))return;
 let saved=pending(d);message='';
 try{
  if(saved){
   phase='recovering';ctx.render();
   const recovered=await ctx.api('/api/casino/round?group='+encodeURIComponent(d.group.id)+'&id='+encodeURIComponent(saved.command.round));
   if(scope!==key)return;
   if(recovered.round.status==='running'){adoptLive(recovered.round);gameId='crash';phase='live';message='';ctx.render();return;}
   if(recovered.round.status==='settled'){
    await finishReceipt(recovered.round,ctx,{state:recovered.state,previous:d,navigate:true,animate:false});return;
   }
   if(recovered.round.status==='expired'||saved.season!==d.group.season){if(ctx.current()===d)ctx.receive(recovered.state);savePending(d,null);phase='idle';message='Esta ronda expirou sem reservar a entrada. Podes preparar outra.';ctx.render();return;}
  }
  if(!saved){
   if(!form)throw new Error('Não há nenhuma ronda por recuperar.');
   stake=form.querySelector('[name=stake]').value;const amount=ctx.cents(stake),parameters=gameId==='crash'?crashSettings(readSettings(form,gameId)):casinoSettings(gameId,readSettings(form,gameId));
   if(amount>10000000)throw new Error('A entrada máxima é 100 000 € virtuais.');if(amount>d.me.cash)throw new Error('Saldo insuficiente nesta liga.');
   settings[gameId]=parameters;result=null;continuation=null;phase='preparing';ctx.render();
   const prepared=ctx.current().casino?.active?.expiresAt>Date.now()?ctx.current().casino.active:await ctx.command({type:'casinoPrepare'});if(scope!==key)return;
   if(prepared.status==='running'){adoptLive(prepared);gameId='crash';phase='live';ctx.render();return;}
   // Fresh client entropy is generated only AFTER receiving the server commitment.
   saved={season:d.group.season,commitment:prepared.commitment,command:{type:gameId==='crash'?'casinoCrashStart':'casinoPlay',round:prepared.id,commitment:prepared.commitment,clientSeed:newClientSeed(),game:gameId,...gameId==='crash'?{rulesVersion:CRASH_VERSION}:{},settings:parameters,stake:amount}};savePending(d,saved);
  }
  gameId=saved.command.game;phase='playing';ctx.render();
  const record=await ctx.command(saved.command);if(scope!==key)return;
  if(record.status==='running'){adoptLive(record);phase='live';ctx.render();document.querySelector('#casino-cashout')?.focus({preventScroll:true});return;}
  await finishReceipt(record,ctx);if(scope===key)document.querySelector('#casino-play')?.focus({preventScroll:true});
 }catch(error){if(scope!==key)return;if([400,409].includes(error.status)&&!['operation_expired','operation_conflict'].includes(error.reason))savePending(d,null);phase='idle';message=error.message;ctx.render();}
}
export async function casinoForm(form,ctx){if(form.id!=='casino-form')return false;await playCasino(form,ctx);return true;}
