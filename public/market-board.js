import {selectionLabel,footballStatLabels,quoteUpdatedAt} from './markets.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const price=value=>value.toFixed(2).replace('.',',');
export const marketCategories=event=>[['all','Todos'],['result','Resultado'],['goals',event.sport==='basketball'?'Pontos':'Golos'],['players','Jogadores'],['stats','Estatísticas']].filter(([key])=>event.sport!=='tennis'||['all','result'].includes(key));
function groupFor(event,key){
 const m=event.marketInfo?.[key];
 if(!m)return {id:'winner',category:'result',name:event.sport==='football'?'Resultado · 90 minutos':'Vencedor do encontro'};
 if(m.kind==='total')return {id:'total',category:'goals',name:event.sport==='football'?'Total de golos':'Total de pontos',paired:true};
 if(m.kind==='team_total')return {id:'team:'+m.side,category:'goals',name:`Golos · ${m.side==='home'?event.home:event.away}`,paired:true};
 if(m.kind==='stat_total')return {id:`stat:${m.stat}:${m.side}`,category:'stats',name:`${footballStatLabels[m.stat]} · ${m.side==='total'?'Total do jogo':m.side==='home'?event.home:event.away}`,paired:true};
 if(m.kind==='player')return {id:'player:'+m.stat,category:'players',name:({goals:'Jogador marca',shots:'Remates por jogador',shots_on_target:'Remates enquadrados',cards:'Cartões por jogador'})[m.stat]};
 return {id:m.kind,category:m.kind==='btts'?'goals':'result',name:({spread:'Handicap',btts:'Ambas as equipas marcam',double_chance:'Dupla hipótese',draw_no_bet:'Empate devolve',correct_score:'Resultado exato'})[m.kind]||'Outros mercados'};
}
function groups(event){
 const groups=new Map();
 for(const [key,value]of Object.entries(event.outcomes)){const info=groupFor(event,key);if(!groups.has(info.id))groups.set(info.id,{...info,selections:[]});groups.get(info.id).selections.push({key,value,market:event.marketInfo?.[key]});}
 return [...groups.values()];
}
function oddButton(event,selection,legs,short){
 const {key,value}=selection,selected=legs.some(l=>l.event===event.id&&l.outcome===key),closed=!!event.result||event.start<=Date.now()||!event.demo&&(Date.now()-quoteUpdatedAt(event,key)>=900000||event.settlementDeadline&&(event.start>=event.settlementDeadline||Date.now()>=event.settlementDeadline));
 return `<button class="board-odd ${selected?'selected':''}" data-action="odd" data-event="${esc(event.id)}" data-outcome="${esc(key)}" aria-pressed="${selected}" aria-label="${esc(selectionLabel(event,key))}, odd ${price(value)}" ${closed?'disabled':''}><span>${esc(short||selectionLabel(event,key))}</span><strong>${price(value)}</strong><span class="board-check" aria-hidden="true">✓</span></button>`;
}
export function marketContent(event,legs,category='all'){
 const sections=groups(event).filter(g=>category==='all'||g.category===category);
 if(!sections.length)return `<div class="board-empty"><strong>Sem mercados ${category==='players'?'de jogadores':category==='stats'?'de estatísticas':'nesta categoria'}</strong><p>A fonte ainda não disponibiliza cotações com liquidação suportada para este encontro.</p></div>`;
 return sections.map(group=>{
  let content;
  if(group.paired){
   const lines=new Map();for(const selection of group.selections){const m=selection.market;if(!lines.has(m.point))lines.set(m.point,{});lines.get(m.point)[m.direction||m.side]=selection;}
   content=`<div class="board-pair-labels" aria-hidden="true"><span>Linha</span><span>Menos</span><span>Mais</span></div>${[...lines].sort(([a],[b])=>a-b).map(([point,sides])=>`<div class="board-pair"><strong>${String(point).replace('.',',')}</strong>${['under','over'].map(side=>sides[side]?oddButton(event,sides[side],legs,side==='over'?'Mais':'Menos'):'<span class="board-unavailable" aria-label="Sem cotação">—</span>').join('')}</div>`).join('')}`;
  }else content=`<div class="board-options ${group.id==='winner'?'winner-options':''}">${group.selections.map(selection=>oddButton(event,selection,legs,selection.key==='home'?event.home:selection.key==='away'?event.away:selection.key==='draw'?'Empate':null)).join('')}</div>`;
  return `<section class="board-group"><h3>${esc(group.name)}</h3>${content}</section>`;
 }).join('');
}
export function marketBoard(event,legs){
 const stats=Object.values(event.marketInfo||{}).some(m=>m.kind==='stat_total')?'<p class="fine-print">Cantos e remates: só 90 minutos e compensação. Estatísticas sem confirmação ficam pendentes e são anuladas ao fim do prazo de 48 horas.</p>':'';
 return `<div class="market-board" data-event="${esc(event.id)}"><div class="market-categories" role="group" aria-label="Tipos de aposta">${marketCategories(event).map(([key,label])=>`<button data-action="marketCategory" data-category="${key}" aria-pressed="${key==='all'}" class="${key==='all'?'selected':''}">${label}</button>`).join('')}</div><div class="market-panel" id="market-panel" role="region" aria-label="Mercados disponíveis">${marketContent(event,legs)}</div>${stats}<p class="board-feedback" role="status"></p><footer class="board-slip"><div><strong class="board-slip-summary">${legs.length?`${legs.length} ${legs.length===1?'seleção':'seleções'} no boletim`:'Escolhe o teu palpite'}</strong><span>Uma seleção por jogo nas múltiplas</span></div><button data-action="slip" class="lime-button" ${legs.length?'':'disabled'}>Ver boletim</button></footer></div>`;
}
export function syncMarketBoard(root,legs){
 for(const button of root.querySelectorAll('.board-odd')){const selected=legs.some(l=>l.event===button.dataset.event&&l.outcome===button.dataset.outcome);button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',selected);}
 root.querySelector('.board-slip-summary').textContent=legs.length?`${legs.length} ${legs.length===1?'seleção':'seleções'} no boletim`:'Escolhe o teu palpite';
 root.querySelector('[data-action=slip]').disabled=!legs.length;
}
