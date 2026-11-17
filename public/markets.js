export const BETTING_SPORTS=['football','basketball'];
export const supportsBetting=event=>BETTING_SPORTS.includes(event?.sport)&&event.provider!=='kalshi';
export const footballStatLabels={corners:'Cantos',shots:'Remates',shots_on_target:'Remates enquadrados'};
export const quoteUpdatedAt=(event,key='home')=>event.quoteUpdated?.[key]??event.updated;
export const quoteNeedsRefresh=(event,key='home',now=Date.now())=>!event.demo&&now-quoteUpdatedAt(event,key)>=900000;
export const canSelectQuote=(event,key='home',now=Date.now())=>supportsBetting(event)&&!event.result&&event.start>now&&Object.hasOwn(event.outcomes,key)&&(!event.settlementDeadline||event.start<event.settlementDeadline&&now<event.settlementDeadline)&&(event.demo||Number.isSafeInteger(quoteUpdatedAt(event,key))&&quoteUpdatedAt(event,key)>0);
export function selectionLabel(event,key){
 const m=event.marketInfo?.[key];
 if(m?.kind==='stat_total')return `${footballStatLabels[m.stat]}${m.side==='total'?'':` · ${m.side==='home'?event.home:event.away}`} · ${m.direction==='over'?'Mais':'Menos'} de ${m.point}`;
 if(m?.kind==='total')return `${m.side==='over'?'Mais':'Menos'} de ${m.point}`;if(m?.kind==='team_total')return `${m.side==='home'?event.home:event.away} · ${m.direction==='over'?'Mais':'Menos'} de ${m.point}`;if(m?.kind==='spread')return `${m.side==='home'?event.home:event.away} ${m.point>=0?'+':''}${m.point}`;if(m?.kind==='btts')return `Ambas marcam · ${m.side==='yes'?'Sim':'Não'}`;if(m?.kind==='double_chance')return ({home_draw:`${event.home} ou empate`,away_draw:`${event.away} ou empate`,home_away:`${event.home} ou ${event.away}`})[m.side];if(m?.kind==='draw_no_bet')return `${m.side==='home'?event.home:event.away} · empate devolve`;if(m?.kind==='correct_score')return `${event.home} ${m.home}–${m.away} ${event.away}`;if(m?.kind==='player')return `${m.playerName} · ${m.stat==='goals'?(m.point===.5?(m.direction==='over'?'Marca a qualquer momento':'Não marca'):m.direction==='over'&&m.point%1===.5?`${Math.ceil(m.point)}+ golos`:`${m.direction==='over'?'Mais':'Menos'} de ${m.point} golos`):m.stat==='shots'?'Remates':m.stat==='shots_on_target'?'Remates enquadrados':'Cartões'}${m.stat==='goals'?'':` · ${m.direction==='over'?'Mais':'Menos'} de ${m.point}`}`;return key==='home'?event.home:key==='away'?event.away:'Empate';
}
export function normalizeMarket(m,sport){
 const check=(ok)=>{if(!ok)throw new Error('Linha de mercado inválida.');},line=()=>check(Number.isFinite(m.point)&&Number.isInteger(m.point*2)&&Math.abs(m.point)<=10000);
 check(m&&typeof m==='object');
 if(m.kind==='total'||m.kind==='spread'){line();check((m.kind==='total'?['over','under']:['home','away']).includes(m.side));check(m.kind!=='total'||m.point>=0);return {kind:m.kind,point:m.point,side:m.side};}
 check(sport==='football');
 if(m.kind==='stat_total'){line();check(m.point>=0&&Object.hasOwn(footballStatLabels,m.stat)&&['total','home','away'].includes(m.side)&&['over','under'].includes(m.direction));return {kind:m.kind,stat:m.stat,point:m.point,side:m.side,direction:m.direction};}
 if(m.kind==='team_total'){line();check(m.point>=0&&['home','away'].includes(m.side)&&['over','under'].includes(m.direction));return {kind:m.kind,point:m.point,side:m.side,direction:m.direction};}
 if(['btts','double_chance','draw_no_bet'].includes(m.kind)){check((m.kind==='btts'?['yes','no']:m.kind==='double_chance'?['home_draw','away_draw','home_away']:['home','away']).includes(m.side));return {kind:m.kind,side:m.side};}
 if(m.kind==='correct_score'){check([m.home,m.away].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=30));return {kind:m.kind,home:m.home,away:m.away};}
 if(m.kind==='player'){line();check(m.point>=0&&/^espn:\d{1,12}$/.test(m.playerId)&&typeof m.playerName==='string'&&m.playerName.length>0&&m.playerName.length<=100&&['goals','shots','shots_on_target','cards'].includes(m.stat)&&['over','under'].includes(m.direction));return {kind:m.kind,stat:m.stat,playerId:m.playerId,playerName:m.playerName,point:m.point,direction:m.direction};}
 check(false);
}
export const bookmakerLabel=key=>({betclic_pt:'Betclic PT',betclic:'Betclic',bovada:'Bovada',unibet:'Unibet',pinnacle:'Pinnacle',draftkings:'DraftKings',fanduel:'FanDuel'})[key]||key||'Fornecedor do encontro';
export function filterMarketQuotes(event,extended){
 if(extended)return event;
 const allowed=key=>['home','away','draw'].includes(key)||['total','spread'].includes(event.marketInfo?.[key]?.kind);
 return {...event,outcomes:Object.fromEntries(Object.entries(event.outcomes).filter(([key])=>allowed(key))),marketInfo:Object.fromEntries(Object.entries(event.marketInfo||{}).filter(([key])=>allowed(key))),quoteUpdated:Object.fromEntries(Object.entries(event.quoteUpdated||{}).filter(([key])=>allowed(key)))};
}
export function normalizeResult(input,event){
  const r=typeof input==='string'?{winner:input}:{...input};
  if(!['home','away','draw','void'].includes(r.winner)||r.winner==='draw'&&!Object.hasOwn(event.outcomes,'draw'))throw new Error('Resultado inválido.');
  if(r.home!==undefined||r.away!==undefined){if(![r.home,r.away].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000))throw new Error('Marcador inválido.');if(r.winner!=='void'&&(r.home>r.away?'home':r.home<r.away?'away':'draw')!==r.winner)throw new Error('Marcador e vencedor não correspondem.');}
  let players;
  if(r.players!==undefined){
    if(event.sport!=='football'||!r.players||typeof r.players!=='object'||Array.isArray(r.players)||Object.keys(r.players).length>100)throw new Error('Estatísticas de jogadores inválidas.');
    players={};
    for(const [id,p]of Object.entries(r.players)){
      if(!/^espn:\d{1,12}$/.test(id)||!p||typeof p.appeared!=='boolean')throw new Error('Identidade ou participação do jogador inválida.');
      const values=Object.fromEntries(['goals','shots','shots_on_target','cards'].filter(k=>p[k]!==undefined).map(k=>[k,p[k]]));
      if(Object.values(values).some(n=>!Number.isSafeInteger(n)||n<0||n>10000)||!p.appeared&&Object.values(values).some(n=>n!==0))throw new Error('Estatística do jogador inválida.');
      players[id]={appeared:p.appeared,...values};
    }
  }
  let stats;
  if(r.stats!==undefined){
    if(event.sport!=='football'||!r.stats||typeof r.stats!=='object'||Array.isArray(r.stats)||Object.keys(r.stats).some(k=>!Object.hasOwn(footballStatLabels,k)))throw new Error('Estatísticas do encontro inválidas.');
    stats={};for(const [key,pair]of Object.entries(r.stats)){
      if(!pair||!['home','away'].every(side=>Number.isSafeInteger(pair[side])&&pair[side]>=0&&pair[side]<=10000))throw new Error('Estatística do encontro inválida.');
      stats[key]={home:pair.home,away:pair.away};
    }
  }
  return {winner:r.winner,...r.home!==undefined?{home:r.home,away:r.away}:{},...players?{players}:{},...stats?{stats}:{}};
}
// New detail may fill gaps; an already recorded fact may only change through correction voting.
export function resultConflicts(event,result){
 if(event.result&&event.result!==result.winner)return true;
 if(event.scores&&result.home!==undefined&&(event.scores.home!==result.home||event.scores.away!==result.away))return true;
 return ['players','stats'].some(field=>Object.entries(result[field]||{}).some(([id,values])=>Object.entries(values).some(([key,value])=>event[field]?.[id]?.[key]!==undefined&&event[field][id][key]!==value)));
}
export function legOutcome(leg,result){
  if(!result?.winner)return null;if(result.winner==='void')return 'void';const m=leg.market;
  if(!m)return result.winner===leg.outcome?'win':'lose';
  if(m.kind==='player'){
    const player=result.players?.[m.playerId];
    if(!player)return result.playersExpired||result.detailsExpired?'void':null;
    if(player.appeared===false)return 'void';
    if(player.appeared!==true||!Number.isFinite(player[m.stat]))return result.playersExpired||result.detailsExpired?'void':null;
    const diff=player[m.stat]-m.point;return diff===0?'void':(m.direction==='under'?diff<0:diff>0)?'win':'lose';
  }
  if(m.kind==='stat_total'){
    const pair=result.stats?.[m.stat];if(!pair)return result.detailsExpired?'void':null;
    const value=m.side==='total'?pair.home+pair.away:pair[m.side];
    if(!Number.isFinite(value))return result.detailsExpired?'void':null;
    const diff=value-m.point;return diff===0?'void':(m.direction==='under'?diff<0:diff>0)?'win':'lose';
  }
  if(m.kind==='double_chance')return (m.side==='home_away'?result.winner!=='draw':result.winner==='draw'||result.winner===(m.side==='home_draw'?'home':'away'))?'win':'lose';
  if(m.kind==='draw_no_bet')return result.winner==='draw'?'void':result.winner===m.side?'win':'lose';
  if(result.home===undefined)return null;
  if(m.kind==='btts')return (result.home>0&&result.away>0)===(m.side==='yes')?'win':'lose';
  if(m.kind==='correct_score')return result.home===m.home&&result.away===m.away?'win':'lose';
  if(!['total','spread','team_total'].includes(m.kind))return null;
  const diff=m.kind==='total'?result.home+result.away-m.point:m.kind==='team_total'?result[m.side]-m.point:(m.side==='home'?result.home-result.away:result.away-result.home)+m.point;
  if(diff===0)return 'void';return ((m.kind==='total'&&m.side==='under'||m.kind==='team_total'&&m.direction==='under')?diff<0:diff>0)?'win':'lose';
}
