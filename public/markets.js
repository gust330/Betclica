export function selectionLabel(event,key){const m=event.marketInfo?.[key];if(m?.kind==='total')return `${m.side==='over'?'Mais':'Menos'} de ${m.point}`;if(m?.kind==='spread')return `${m.side==='home'?event.home:event.away} ${m.point>=0?'+':''}${m.point}`;return key==='home'?event.home:key==='away'?event.away:'Empate';}
export function normalizeResult(input,event){
  const r=typeof input==='string'?{winner:input}:{...input};
  if(!['home','away','draw','void'].includes(r.winner)||r.winner==='draw'&&!Object.hasOwn(event.outcomes,'draw'))throw new Error('Resultado inválido.');
  if(r.home!==undefined||r.away!==undefined){if(![r.home,r.away].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000))throw new Error('Marcador inválido.');if(r.winner!=='void'&&(r.home>r.away?'home':r.home<r.away?'away':'draw')!==r.winner)throw new Error('Marcador e vencedor não correspondem.');}
  return {winner:r.winner,...r.home!==undefined?{home:r.home,away:r.away}:{}};
}
export function legOutcome(leg,result){
  if(!result?.winner)return null;if(result.winner==='void')return 'void';const m=leg.market;
  if(!m)return result.winner===leg.outcome?'win':'lose';
  if(result.home===undefined)return null;
  const diff=m.kind==='total'?result.home+result.away-m.point:(m.side==='home'?result.home-result.away:result.away-result.home)+m.point;
  if(diff===0)return 'void';return (m.kind==='total'&&m.side==='under'?diff<0:diff>0)?'win':'lose';
}
