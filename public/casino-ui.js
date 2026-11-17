import {CASINO_GAMES,CRASH_TARGETS,PLINKO_PAY,SLOT_PAY,WHEEL_PAY,RED_NUMBERS,casinoSettings} from './casino-rules.js';
import {newClientSeed,verifyCasinoRound} from './casino-verify.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(n/100),mult=n=>new Intl.NumberFormat('pt-PT',{maximumFractionDigits:3}).format(n)+'×';
const knownProofs=new Map();
let catalogScroll=0;
let scope='',gameId=null,category='Todos',search='',stake='2',settings={},phase='idle',result=null,proof=null,message='';
const pendingKey=d=>`betclica-casino:${d.user}:${d.group.id}`;
function pending(d){try{return JSON.parse(sessionStorage.getItem(pendingKey(d))||'null');}catch{throw new Error('Permite o armazenamento desta sessão para recuperar rondas em segurança.');}}
function savePending(d,value){if(value)sessionStorage.setItem(pendingKey(d),JSON.stringify(value));else sessionStorage.removeItem(pendingKey(d));}
export function resetCasino(){scope='';gameId=null;phase='idle';result=null;proof=null;message='';settings={};stake='2';knownProofs.clear();}
function ensureScope(d){const key=[d.user,d.group.id,d.group.season].join(':');if(!scope){scope=key;return;}if(scope!==key){resetCasino();scope=key;}}
const game=id=>CASINO_GAMES.find(g=>g.id===id);
const searchText=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-PT').trim();
const svg=(body,cls='')=>`<svg class="casino-art ${cls}" viewBox="0 0 320 200" fill="none" aria-hidden="true">${body}</svg>`;
function symbol(n,x=0,y=0,size=40){
 const shapes=[`<path d="M-13 0a8 8 0 1 0 14 5M1-3a8 8 0 1 0 13 8M-5-5 2-21l9 15M2-21q12-4 17 2"/>`,`<path d="m0-20 19 20-19 20-19-20Z"/>`,`<path d="m0-20 5 14 15 0-12 9 4 15-12-9-12 9 4-15-12-9h15Z"/>`,`<path d="M-15-15h30L0 20M-10-8h20"/>`,`<circle r="19"/><path d="M0-12v24M-12 0h24"/>`];
 return `<g transform="translate(${x} ${y}) scale(${size/40})" stroke="currentColor" stroke-width="3" stroke-linejoin="round">${shapes[n]}</g>`;
}
export function casinoArt(id,r){
 const o=r?.outcome;
 if(id==='crash')return svg(`<path class="crash-curve" d="M24 173C130 175 216 159 294 26" stroke="currentColor" stroke-width="4"/><path d="m278 32 16-6-2 17" stroke="currentColor" stroke-width="3"/><path d="M24 25v148h275" stroke="currentColor" opacity=".16"/><text x="160" y="105" text-anchor="middle" fill="currentColor" class="casino-svg-number">${o?mult(o.point/100):'2,00×'}</text>`,'art-crash');
 if(id==='plinko'){
  let pegs='';for(let row=0;row<8;row++)for(let col=0;col<=row;col++)pegs+=`<circle cx="${160+(col-row/2)*23}" cy="${25+row*18}" r="3" fill="currentColor" opacity=".45"/>`;
  const bucket=o?.bucket??4;return svg(pegs+`<circle class="plinko-ball" cx="${160+(bucket-4)*23}" cy="176" r="7" fill="currentColor"/>`+PLINKO_PAY.map((v,i)=>`<rect x="${49+i*25}" y="187" width="22" height="8" rx="2" fill="currentColor" opacity="${i===bucket?1:.25}"/>`).join(''),'art-plinko');
 }
 if(id==='slots')return svg([0,1,2].map((i)=>`<rect x="${23+i*95}" y="44" width="84" height="112" rx="12" stroke="currentColor" opacity=".5"/>${symbol(o?.reels[i]??[0,2,3][i],65+i*95,100,48)}`).join(''),'art-slots');
 if(id==='roulette'||id==='wheel'){
  const order=id==='roulette'?[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]:Array.from({length:12},(_,i)=>i),count=order.length;
  const drawn=id==='roulette'?o?.number:o?.sector,index=drawn===undefined?0:order.indexOf(drawn),rotation=drawn===undefined?0:-(index+.5)*360/count;
  const sectors=order.map((n,i)=>{const angle=(i+.5)*2*Math.PI/count,fill=id==='roulette'?(n===0?'#2d694d':RED_NUMBERS.includes(n)?'#9c393b':'#181d16'):WHEEL_PAY[n]===0?'#22271d':'var(--casino-ink)';return `<g transform="rotate(${i*360/count})"><path d="M0 0 0-86 A86 86 0 0 1 ${Math.sin(2*Math.PI/count)*86} ${-Math.cos(2*Math.PI/count)*86}Z" fill="${fill}" fill-opacity="${id==='wheel'&&WHEEL_PAY[n]!==0?.4:1}" stroke="${i===index&&drawn!==undefined?'#f0f3e9':'#657052'}" stroke-width="${i===index&&drawn!==undefined?2:1}"/><text x="${Math.sin(Math.PI/count)*67}" y="${-Math.cos(Math.PI/count)*67+3}" text-anchor="middle" fill="#f0f3e9" font-size="${id==='roulette'?8:11}">${id==='roulette'?n:mult(WHEEL_PAY[n])}</text></g>`;}).join('');
  return svg(`<g class="casino-wheel" data-rotation="${rotation}" data-outcome="${drawn??''}" transform="translate(160 100) rotate(${rotation})">${sectors}</g><g transform="translate(160 100)"><circle r="34" fill="var(--casino-surface)" stroke="currentColor"/><text y="12" text-anchor="middle" fill="currentColor" class="casino-svg-number">${o?(id==='wheel'?mult(WHEEL_PAY[drawn]):drawn):id==='wheel'?'×':'0'}</text></g><path d="m154 5 6 13 6-13" fill="#f0f3e9"/>`,'art-wheel');
 }
 if(id==='coin')return svg(`<g class="casino-coin" transform="translate(160 100)"><circle r="66" stroke="currentColor" stroke-width="3"/><circle r="56" stroke="currentColor" opacity=".35"/><text y="20" text-anchor="middle" fill="currentColor" class="casino-coin-letter">${o?.side==='tails'?'B':'€'}</text></g>`,'art-coin');
 if(id==='keno')return svg(Array.from({length:20},(_,i)=>{const x=58+(i%5)*51,y=30+Math.floor(i/5)*45;return `<rect x="${x-18}" y="${y-15}" width="36" height="32" rx="6" fill="currentColor" fill-opacity="${o?.draw.includes(i+1)?.4:.08}"/><text x="${x}" y="${y+7}" text-anchor="middle" fill="currentColor" font-size="17">${i+1}</text>`;}).join(''),'art-keno');
 if(id==='sicbo')return svg([0,1,2].map(i=>`<g transform="translate(${65+i*95} 100) rotate(${i%2?12:-8})"><rect x="-34" y="-34" width="68" height="68" rx="12" stroke="currentColor" stroke-width="2"/><text y="14" text-anchor="middle" fill="currentColor" font-size="42">${o?.dice[i]??[3,5,2][i]}</text></g>`).join(''),'art-dice');
 return svg(`<path d="M35 145h250" stroke="currentColor" opacity=".3"/><circle cx="${35+(o?.roll??5000)/10000*250}" cy="145" r="9" fill="currentColor"/><text x="160" y="105" text-anchor="middle" fill="currentColor" class="casino-svg-number">${o?(o.roll/100).toFixed(2):'50,00'}</text>`,'art-dice');
}
function outcomeText(r){const o=r.outcome;return ({crash:()=>`Quebrou em ${mult(o.point/100)} · alvo ${mult(r.settings.target/100)}`,plinko:()=>`Destino ${o.bucket+1} de 9`,slots:()=>o.reels.map(i=>['Cereja','Diamante','Estrela','Sete','Sol'][i]).join(' · '),roulette:()=>`Número ${o.number} · ${o.number===0?'verde':RED_NUMBERS.includes(o.number)?'vermelho':'preto'}`,dice:()=>`Resultado ${(o.roll/100).toFixed(2)}`,coin:()=>o.side==='heads'?'Saiu cara':'Saiu coroa',wheel:()=>`Setor ${o.sector+1} de 12`,keno:()=>`Saíram ${o.draw.join(', ')} · ${o.matches} acertos`,sicbo:()=>`${o.dice.join(' + ')} = ${o.sum}`})[r.game]();}
function rules(id){
 return ({crash:'O alvo fica fixo antes da ronda e o levantamento é automático. Um inteiro uniforme entre 0 e 999 999 determina o ponto de quebra: floor(100 000 000 / (n + 1)), em centésimos. Se atingir o alvo, recebes a entrada × alvo. Não há vantagem em reagir depressa.',plinko:'Cada um dos oito desvios tem 50% para cada lado, independentemente. Os nove destinos pagam '+PLINKO_PAY.map(n=>mult(n/100)).join(' · ')+'. A animação segue os desvios sorteados.',slots:'Cada rolo escolhe um dos cinco símbolos com igual probabilidade. Três iguais pagam '+SLOT_PAY.map(mult).join(' · ')+', pela ordem dos símbolos. Exatamente dois iguais devolvem 0,5×; três diferentes pagam zero. Uma única linha, sem quase-vitórias fabricadas.',roulette:'Cada número de 0 a 36 tem probabilidade 1/37. Um número exato paga 37×. Cor ou paridade exclui o zero e paga 37/18×. A tabela é diferente da roleta com margem da casa: aqui não existe margem.',dice:'O resultado é um inteiro uniforme de 0 a 9 999, mostrado com duas casas. Ganha se for estritamente inferior ao limite escolhido. Retorno: 100 / limite × entrada.',coin:'Cara e coroa têm a mesma probabilidade: 50%. Acertar paga 2× a entrada.',wheel:'Os 12 setores têm a mesma probabilidade. Pela ordem da roda: '+WHEEL_PAY.map(mult).join(' · ')+'.',keno:'Escolhe três números de 1 a 20. Saem cinco números distintos, sem reposição. Dois acertos pagam 4×; três pagam 54×. Zero ou um acerto paga zero.',sicbo:'Três dados independentes de seis faces. Baixo (soma 3–10) ou alto (11–18) paga 2×. Três iguais paga 36×. Triplos também contam na soma baixo/alto.'})[id];
}
function choices(id){
 const p=settings[id]||casinoSettings(id);
 const select=(name,label,items,value)=>`<label class="field">${label}<select id="casino-${name}" name="${name}">${items.map(([v,text])=>`<option value="${v}" ${String(value)===String(v)?'selected':''}>${text}</option>`).join('')}</select></label>`;
 if(id==='crash')return select('target','Levantar automaticamente em',CRASH_TARGETS.map(v=>[v,mult(v/100)]),p.target);
 if(id==='dice')return select('threshold','Resultado inferior a',[10,25,50,75,90].map(v=>[v,v.toFixed(2)]),p.threshold);
 if(id==='coin')return select('side','A tua escolha',[['heads','Cara'],['tails','Coroa']],p.side);
 if(id==='sicbo')return select('bet','A tua escolha',[['low','Baixo · 3–10'],['high','Alto · 11–18'],['triple','Três iguais']],p.bet);
 if(id==='roulette')return select('bet','A tua escolha',[['red','Vermelho'],['black','Preto'],['even','Par'],['odd','Ímpar'],['number','Número exato']],p.bet)+`<label class="field roulette-number" ${p.bet!=='number'?'hidden':''}>Número<input id="casino-number" name="number" type="number" min="0" max="36" value="${p.number??0}"></label>`;
 if(id==='keno')return `<fieldset class="keno-choices"><legend>Escolhe três números <span class="keno-count">${p.picks.length}/3</span></legend><div>${Array.from({length:20},(_,i)=>`<label><input id="casino-pick-${i+1}" type="checkbox" name="picks" value="${i+1}" ${p.picks.includes(i+1)?'checked':''}><span>${i+1}</span></label>`).join('')}</div></fieldset>`;
 return '';
}
function receipt(round){knownProofs.set(round.id,round);return `<article class="casino-receipt"><div><strong>${esc(game(round.game)?.name||round.game)}</strong><small>${new Date(round.finishedAt).toLocaleString('pt-PT')}</small></div><span>Entrada ${money(round.stake)}</span><strong class="${round.payout>round.stake?'positive':''}">${money(round.payout)} <small>retorno</small></strong><button data-action="casinoProof" data-round="${round.id}" class="subtle-button">Verificar</button></article>`;}
export function casinoHistory(rounds=[]){rounds=rounds.filter(r=>r.status==='settled');return rounds.length?`<div class="casino-history">${rounds.map(receipt).join('')}</div>`:'<p class="fine-print">Ainda não jogaste nesta época.</p>';}
export function casinoView(d){
 ensureScope(d);const uncertain=pending(d),g=game(gameId);
 if(!g){const list=CASINO_GAMES.filter(g=>(category==='Todos'||g.tag===category)&&searchText(`${g.id} ${g.name} ${g.description} ${g.id==='plinko'?'pling':''}`).includes(searchText(search)));
  return `<section class="casino-lounge"><header class="casino-heading"><div><h1 id="casino-lounge-title" tabindex="-1">A sorte também conta.</h1><p>Nove jogos. A mesma carteira. Tudo entra no ranking da tua liga.</p></div><button data-action="casinoFairness" class="subtle-button">Como verificamos a sorte ${'<span aria-hidden="true">↗</span>'}</button></header>${uncertain?'<p class="casino-notice">Tens uma ronda por confirmar. <button data-action="casinoRecover" class="subtle-button">Recuperar ronda</button></p>':''}<div class="casino-catalogue-tools"><div class="casino-categories" role="group" aria-label="Categorias de casino">${['Todos','Clássicos','Instantâneos','Mesa','Multiplicadores'].map(c=>`<button data-action="casinoCategory" data-category="${c}" aria-pressed="${c===category}">${c}</button>`).join('')}</div><label class="casino-search">Procurar jogos<input id="casino-search" type="search" value="${esc(search)}" placeholder="Crash, Plinko, roleta…"></label></div><div class="casino-grid">${list.map(g=>`<button class="casino-cover cover-${g.id} color-${g.color}" data-action="casinoGame" data-game="${g.id}"><span class="cover-art">${casinoArt(g.id)}</span><span class="cover-label"><strong>${g.name}</strong><span>${g.description}</span></span><span class="cover-play" aria-hidden="true">↗</span></button>`).join('')||'<p class="casino-empty">Nenhum jogo encontrado. Tenta outro nome ou categoria.</p>'}</div><footer class="casino-footer"><p>Sem margem da casa · 100% de retorno teórico antes do arredondamento em cêntimos. Cada ronda é independente; perdas anteriores não aumentam a probabilidade de ganhar.</p><p>Só euros virtuais. Sem depósitos, levantamentos ou prémios convertíveis.</p></footer><section class="casino-recent"><h2>As tuas últimas rondas</h2>${casinoHistory(d.casino?.rounds?.slice(0,10))}</section></section>`;
 }
 const rolling=['preparing','playing','revealing','recovering'].includes(phase),r=result?.game===g.id?result:null;
 return `<section class="casino-game-page color-${g.color}"><header class="casino-game-heading"><button data-action="casinoBack" class="subtle-button">← Todos os jogos</button><h1 id="casino-game-title" tabindex="-1">${g.name}</h1><button data-action="casinoFairness" class="subtle-button">Sorte verificável</button></header><div class="casino-game-layout"><div class="casino-stage" data-phase="${phase}" data-game="${g.id}">${casinoArt(g.id,r)}${g.id==='plinko'?`<ol class="plinko-returns" aria-label="Retorno por destino, da esquerda para a direita">${PLINKO_PAY.map((n,i)=>`<li ${r?.outcome.bucket===i?'data-hit="true"':''}>${mult(n/100)}</li>`).join('')}</ol>`:''}<div class="casino-result" role="status" aria-live="polite">${rolling?(phase==='revealing'?'A revelar a ronda…':'A confirmar a ronda…'):r?`<strong>${r.payout>r.stake?'Retorno superior à entrada':r.payout===r.stake?'Entrada devolvida':r.payout?'Retorno parcial':'Sem retorno nesta ronda'}</strong><span>${money(r.payout)}</span><small>${esc(outcomeText(r))}</small><small>Entrada ${money(r.stake)} · ${mult(r.num/r.den)}</small>`:'<strong>A próxima ronda é tua.</strong><span class="casino-stage-note">Escolhe a entrada e joga quando quiseres.</span>'}</div></div><form id="casino-form" class="casino-controls"><div class="casino-control-balance"><span>Carteira desta liga</span><strong>${money(d.me.cash)}</strong></div><fieldset ${rolling||uncertain?'disabled':''}>${choices(g.id)}<label class="field">Entrada em euros virtuais<input id="casino-stake" name="stake" type="text" inputmode="decimal" autocomplete="off" value="${esc(stake)}" required></label><div class="casino-stakes">${[1,2,5,10].map(v=>`<button type="button" data-action="casinoStake" data-stake="${v}" class="subtle-button">${v} €</button>`).join('')}</div><button type="submit" class="lime-button full" ${rolling||uncertain||d.group.end<=Date.now()||d.group.closed?'disabled':''}>${uncertain?'Ronda anterior por confirmar':rolling?'Ronda em curso…':'Jogar · '+money(Number(stake.replace(',','.'))*100||0)}</button></fieldset>${uncertain?`<p class="fine-print">Ronda pendente: ${esc(game(uncertain.command.game)?.name)} · entrada ${money(uncertain.command.stake)}.</p><button type="button" data-action="casinoRecover" class="lime-button full">Recuperar esta ronda</button>`:''}<p class="form-error" role="alert">${esc(message)}</p><details class="casino-commit"><summary>Compromisso da próxima ronda</summary><code>${esc(d.casino?.active?.commitment||'A preparar antes do sorteio…')}</code><p>A semente do dispositivo só é criada depois deste compromisso.</p></details><p class="fine-print">Uma confirmação, uma ronda. A entrada e o retorno são registados juntos na carteira e no ranking.</p>${r?`<button type="button" class="subtle-button full" data-action="casinoProof" data-round="${r.id}">Verificar esta ronda</button>`:''}</form></div><details class="casino-rules"><summary>Probabilidades, retornos e regras</summary><p>${esc(rules(g.id))}</p><p>Retorno teórico de 100% antes de arredondar o retorno final por defeito ao cêntimo. Cada ronda é independente. Uma tabela justa não garante lucro numa sessão.</p></details><section class="casino-recent"><h2>Últimas rondas · ${g.name}</h2>${casinoHistory(d.casino?.rounds?.filter(r=>r.game===g.id).slice(0,8))}</section></section>`;
}
function readSettings(form,id){const f=new FormData(form);if(id==='crash')return {target:Number(f.get('target'))};if(id==='dice')return {threshold:Number(f.get('threshold'))};if(id==='coin')return {side:f.get('side')};if(id==='sicbo')return {bet:f.get('bet')};if(id==='roulette')return {bet:f.get('bet'),...f.get('bet')==='number'?{number:Number(f.get('number'))}:{}};if(id==='keno')return {picks:f.getAll('picks').map(Number)};return {};}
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
 if(['casinoGame','casinoBack','casinoCategory'].includes(action)&&['preparing','playing','revealing','recovering'].includes(phase))throw new Error('Aguarda a confirmação desta ronda.');
 if(action==='casinoGame'){catalogScroll=window.scrollY;gameId=el.dataset.game;phase='preparing';result=null;message='';ctx.render();window.scrollTo({top:0,behavior:'instant'});try{await ctx.command({type:'casinoPrepare'});}finally{phase='idle';ctx.render();}document.querySelector('.casino-game-heading h1')?.setAttribute('tabindex','-1');document.querySelector('.casino-game-heading h1')?.focus({preventScroll:true});}
 if(action==='casinoBack'){const previous=gameId;gameId=null;message='';ctx.render();(document.querySelector('[data-action=casinoGame][data-game="'+previous+'"]')||document.querySelector('#casino-lounge-title'))?.focus({preventScroll:true});window.scrollTo({top:catalogScroll,behavior:'instant'});}
 if(action==='casinoCategory'){category=el.dataset.category;ctx.render();}
 if(action==='casinoStake'){stake=el.dataset.stake;ctx.render();}
 if(action==='casinoFairness')ctx.modal('A sorte, à vista',`<div class="casino-proof"><p>Usamos um compromisso SHA-256 e sorteios HMAC-SHA256. O servidor compromete uma semente antes de o teu dispositivo gerar outra. Depois da ronda, ambas são reveladas e podes reproduzir o resultado.</p><p>A seleção dos inteiros usa rejeição para evitar enviesamento. A tua identidade, saldo, entrada e resultados anteriores não entram no gerador. Os jogos não têm margem da casa; os retornos são arredondados por defeito ao cêntimo.</p><p>Este é um sistema verificável de euros virtuais, sem certificação de laboratório de jogo. A verificação demonstra a correspondência do compromisso e do resultado; não é uma promessa de lucro.</p><p>O código e as tabelas são públicos na aplicação. Cada recibo inclui a prova completa.</p></div>`);
 if(action==='casinoProof'){
  proof=knownProofs.get(el.dataset.round)||(d.casino?.rounds||[]).find(r=>r.id===el.dataset.round)||result?.id===el.dataset.round&&result; if(!proof)throw new Error('Esta ronda já não está nesta página. Consulta o histórico da época.');
  ctx.modal('Verificar ronda',`<div class="casino-proof"><p>${esc(game(proof.game)?.name)} · Entrada ${money(proof.stake)} · Retorno ${money(proof.payout)}</p><dl>${[['Ronda',proof.id],['Compromisso antes da jogada',proof.commitment],['Semente do servidor revelada',proof.serverSeed],['Semente do dispositivo',proof.clientSeed],['Versão',proof.version]].map(([k,v])=>`<div><dt>${k}</dt><dd><code>${esc(v)}</code></dd></div>`).join('')}</dl><button class="lime-button full" data-action="casinoVerify">Recalcular e verificar</button><button class="subtle-button full" data-action="casinoDownload">Descarregar prova JSON</button><p class="casino-proof-status" role="status"></p></div>`);
 }
 if(action==='casinoVerify'){const selected=proof,key=scope,valid=await verifyCasinoRound(selected);if(scope!==key||proof!==selected||!ctx.sheet.open||!ctx.sheet.querySelector('.casino-proof-status'))return true;ctx.sheet.querySelector('.casino-proof-status').textContent=valid?'Verificado: compromisso, sorteio e retorno coincidem.':'Falha na verificação. Não foi possível confirmar esta prova.';}
 if(action==='casinoDownload'){const url=URL.createObjectURL(new Blob([JSON.stringify(proof,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='betclica-ronda-'+proof.id+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 if(action==='casinoRecover')await playCasino(null,ctx);
 return true;
}
async function animateCasino(record){
 const stage=document.querySelector('.casino-stage');if(!stage||matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.input==='keyboard')return;
 const art=stage.querySelector('.casino-art'),ease=getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim()||'cubic-bezier(.23,1,.32,1)';
 let target=art,frames=[{opacity:.3,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],duration=250,easing=ease;
 if(record.game==='plinko'){
  target=art.querySelector('.plinko-ball');let x=160;const finalX=160+(record.outcome.bucket-4)*23;
  frames=[{transform:`translate(${x-finalX}px,-160px)`}];for(let i=0;i<8;i++){x+=record.outcome.path[i]?11.5:-11.5;frames.push({transform:`translate(${x-finalX}px,${(i+1)*20-160}px)`});}duration=1000;easing='linear';
 }else if(record.game==='coin'){target=art.querySelector('.casino-coin');frames=[{transform:'rotateY(720deg)',opacity:.4},{transform:'rotateY(0deg)',opacity:1}];duration=700;}
 else if(['wheel','roulette'].includes(record.game)){target=art.querySelector('.casino-wheel');const rotation=Number(target.dataset.rotation);frames=[{transform:`translate(160px,100px) rotate(${rotation-720}deg)`},{transform:`translate(160px,100px) rotate(${rotation}deg)`}];duration=900;}
 else if(record.game==='crash'){target=art.querySelector('.crash-curve');target.style.transformOrigin='24px 173px';frames=[{transform:'scale(.05)',opacity:.4},{transform:'scale(1)',opacity:1}];duration=700;}
 const animation=target.animate(frames,{duration,easing});await animation.finished.catch(()=>{});
}
async function playCasino(form,ctx){
 const d=ctx.current();ensureScope(d);const key=scope;if(['preparing','playing','revealing','recovering'].includes(phase))return;
 let saved=pending(d);message='';
 try{
  if(saved){
   phase='recovering';ctx.render();
   const recovered=await ctx.api('/api/casino/round?group='+encodeURIComponent(d.group.id)+'&id='+encodeURIComponent(saved.command.round));
   if(scope!==key)return;
   if(recovered.round.status==='settled'){
    const valid=await verifyCasinoRound(recovered.round,saved.commitment,saved.command);if(scope!==key)return;if(!valid)throw new Error('A prova da ronda anterior não coincide.');
    if(ctx.current()===d)ctx.receive(recovered.state);savePending(d,null);result=recovered.round;gameId=result.game;phase='result';message=saved.season!==d.group.season?'Ronda recuperada da época anterior; o saldo atual não foi alterado.':'';ctx.render();return;
   }
   if(recovered.round.status==='expired'||saved.season!==d.group.season){if(ctx.current()===d)ctx.receive(recovered.state);savePending(d,null);phase='idle';message='Esta ronda expirou sem reservar a entrada. Podes preparar outra.';ctx.render();return;}
  }
  if(!saved){
   if(!form)throw new Error('Não há nenhuma ronda por recuperar.');
   stake=form.querySelector('[name=stake]').value;const amount=ctx.cents(stake),parameters=casinoSettings(gameId,readSettings(form,gameId));
   if(amount>10000000)throw new Error('A entrada máxima é 100 000 € virtuais.');if(amount>d.me.cash)throw new Error('Saldo insuficiente nesta liga.');
   settings[gameId]=parameters;phase='preparing';ctx.render();
   const prepared=ctx.current().casino?.active?.expiresAt>Date.now()?ctx.current().casino.active:await ctx.command({type:'casinoPrepare'});if(scope!==key)return;
   // Fresh client entropy is generated only AFTER receiving the server commitment.
   saved={season:d.group.season,commitment:prepared.commitment,command:{type:'casinoPlay',round:prepared.id,commitment:prepared.commitment,clientSeed:newClientSeed(),game:gameId,settings:parameters,stake:amount}};savePending(d,saved);
  }
  gameId=saved.command.game;phase='playing';ctx.render();
  const record=await ctx.command(saved.command);if(scope!==key)return;
  const valid=await verifyCasinoRound(record,saved.commitment,saved.command);if(scope!==key)return;if(!valid)throw new Error('A prova da ronda não coincide. Guarda a prova e não repitas a entrada.');
  result=record;savePending(d,null);phase='revealing';ctx.render();
  await animateCasino(record);
  if(scope!==key)return;phase='result';ctx.render();
 }catch(error){if(scope!==key)return;if([400,409].includes(error.status)&&!['operation_expired','operation_conflict'].includes(error.reason))savePending(d,null);phase='idle';message=error.message;ctx.render();}
}
export async function casinoForm(form,ctx){if(form.id!=='casino-form')return false;await playCasino(form,ctx);return true;}
