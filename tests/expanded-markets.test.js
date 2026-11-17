import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMarket,normalizeResult,legOutcome,selectionLabel} from '../public/markets.js';
import {createDemo,execute,settle,pendingEvents,expireUnresolved} from '../src/engine.js';
import {upgradeState,createGroup} from '../src/leagues.js';
import {mergeFeed,normalizeFeed,fetchBatch} from '../src/feed.js';
import {footballPlayers,footballStats,footballDetails} from '../src/regulation.js';
import {normalizePropLine,fetchPropLine} from '../src/propline.js';
import {marketContent} from '../public/market-board.js';
import {accountAction} from '../public/accounts.js';
const playerId='espn:100',playerMarket={kind:'player',playerId,playerName:'Fixture Player',stat:'goals',point:.5,direction:'over'};
const evaluate=(market,result)=>legOutcome({market,outcome:'home'},{winner:'home',home:2,away:1,...result});
export function footballSummary(){
 const roster=side=>Array.from({length:12},(_,i)=>({athlete:{id:String(side*100+i)},starter:i<11,subbedIn:false,stats:[{name:'appearances',value:i<11?1:0},{name:'subIns',value:0},{name:'totalGoals',value:side===1&&i===0?1:0},{name:'ownGoals',value:0}]}));
 return {header:{id:'900',competitions:[{id:'900',status:{type:{completed:true,name:'STATUS_FULL_TIME'}},competitors:[{id:'10',homeAway:'home',score:'1'},{id:'20',homeAway:'away',score:'0'}]}]},rosters:[{team:{id:'10'},roster:roster(1)},{team:{id:'20'},roster:roster(2)}],keyEvents:[{id:'g1',scoringPlay:true,type:{type:'goal'},team:{id:'10'},period:{number:1},participants:[{athlete:{id:'100'}}]}]};
}
const identity={espn_event_id:'900',home_team_id:'espn.soccer:10',away_team_id:'espn.soccer:20'};
function statSummary(){const data=footballSummary();data.boxscore={teams:[['10',4,23,8],['20',6,8,2]].map(([id,corners,shots,target])=>({team:{id},statistics:[{name:'wonCorners',displayValue:String(corners)},{name:'totalShots',displayValue:String(shots)},{name:'shotsOnTarget',displayValue:String(target)}]}))};return data;}
const statMarket={kind:'stat_total',stat:'corners',side:'total',direction:'over',point:9.5};
function liveState(){
 const s=upgradeState(createDemo()),e={id:'propline:soccer_epl:x',provider:'propline',providerSport:'soccer_epl',providerEventId:'x',providerEspnEventId:'900',providerHomeId:identity.home_team_id,providerAwayId:identity.away_team_id,sport:'football',league:'Premier League',home:'Home',away:'Away',start:Date.now()+3600000,updated:Date.now(),outcomes:{home:2,draw:3,away:4,scorer:2.3},marketInfo:{scorer:{...playerMarket}},demo:false,result:null};
 s.events.push(e);const group=createGroup(s,'u1',{name:'Market fixture',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});return {s,e,group};
}
test('score-derived families settle explicit propositions, pushes and clean-sheet cases',()=>{
 assert.equal(evaluate({kind:'btts',side:'yes'}),'win');assert.equal(evaluate({kind:'btts',side:'yes'},{away:0}),'lose');
 assert.equal(evaluate({kind:'double_chance',side:'away_draw'},{winner:'draw'}),'win');assert.equal(evaluate({kind:'double_chance',side:'home_away'},{winner:'draw'}),'lose');
 assert.equal(evaluate({kind:'draw_no_bet',side:'home'},{winner:'draw'}),'void');
 assert.equal(evaluate({kind:'team_total',side:'home',direction:'over',point:2}),'void');assert.equal(evaluate({kind:'team_total',side:'away',direction:'under',point:1.5}),'win');
 assert.equal(evaluate({kind:'correct_score',home:2,away:1}),'win');assert.equal(evaluate({kind:'correct_score',home:1,away:2}),'lose');
});
test('market/result grammar rejects unsupported sports, quarter lines and invented players',()=>{
 assert.throws(()=>normalizeMarket({kind:'total',side:'over',point:2.25},'football'));
 assert.throws(()=>normalizeMarket({kind:'btts',side:'yes'},'basketball'));
 assert.throws(()=>normalizeMarket({...playerMarket,playerId:'same name'},'football'));
 assert.throws(()=>normalizeResult({winner:'home',players:{[playerId]:{appeared:false,goals:1}}},{sport:'football',outcomes:{home:2,away:3}}));
 assert.equal(normalizeMarket(playerMarket,'football').playerId,playerId);
});
test('scorer results distinguish missing, zero goals, a scorer and a non-player',()=>{
 assert.equal(evaluate(playerMarket),null);
 assert.equal(evaluate(playerMarket,{players:{[playerId]:{appeared:true,goals:0}}}),'lose');
 assert.equal(evaluate(playerMarket,{players:{[playerId]:{appeared:true,goals:1}}}),'win');
 assert.equal(evaluate(playerMarket,{players:{[playerId]:{appeared:false,goals:0}}}),'void');
 assert.equal(evaluate(playerMarket,{playersExpired:true}),'void');
});
test('stat totals distinguish zero, missing, pushes, team counts and invalid input',()=>{
 assert.equal(evaluate(statMarket),null);assert.equal(evaluate(statMarket,{detailsExpired:true}),'void');
 assert.equal(evaluate(statMarket,{stats:{corners:{home:4,away:6}}}),'win');assert.equal(evaluate({...statMarket,point:10},{stats:{corners:{home:4,away:6}}}),'void');
 assert.equal(evaluate({...statMarket,side:'home',direction:'under',point:.5},{stats:{corners:{home:0,away:6}}}),'win');
 for(const market of [{...statMarket,point:2.25},{...statMarket,stat:'cards'},{...statMarket,side:'invented'}])assert.throws(()=>normalizeMarket(market,'football'));
 assert.throws(()=>normalizeResult({winner:'home',stats:{corners:{home:4}}},{sport:'football',outcomes:{home:2,away:3}}));
 assert.throws(()=>normalizeResult({winner:'home',stats:{corners:{home:-1,away:2}}},{sport:'football',outcomes:{home:2,away:3}}));
});
test('stat results are keyed to exact teams, require explicit counts and exclude AET aggregates',()=>{
 const data=statSummary();data.boxscore.teams.reverse();
 assert.deepEqual(footballStats(data,identity).stats,{corners:{home:4,away:6},shots:{home:23,away:8},shots_on_target:{home:8,away:2}});
 assert.equal(footballStats(data,{...identity,home_team_id:'espn.soccer:20'}),null);
 delete data.rosters;assert(footballDetails(data,identity).stats);assert(!footballDetails(data,identity).players,'Missing rosters must not erase verified match stats');
 data.boxscore.teams[0].statistics.find(s=>s.name==='wonCorners').displayValue='—';assert(!footballStats(data,identity).stats.corners);
 data.boxscore.teams[0].statistics.push({name:'shotsOnTarget',displayValue:'2'});assert(!footballStats(data,identity).stats.shots_on_target);
 data.header.competitions[0].status={period:4,type:{completed:true,name:'STATUS_FINAL_AET'}};assert.equal(footballStats(data,identity).stats,undefined);
});
test('late stats survive quote withdrawal, settle a mixed parlay once and expire only unresolved legs',()=>{
 const {s,e,group}=liveState();e.outcomes.corners=1.9;e.marketInfo.corners=statMarket;
 const other={...structuredClone(e),id:'propline:soccer_epl:y'};s.events.push(other);
 const bet=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:e.id,outcome:'corners',odds:1.9},{event:other.id,outcome:'home',odds:2}]});
 const missing=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:other.id,outcome:'corners',odds:1.9}]});
 e.marketInfo={};e.outcomes={home:2,away:4,draw:3};settle(s,e.id,{winner:'home',home:1,away:0});settle(s,other.id,{winner:'home',home:1,away:0});
 assert(e.statResultsRequired);assert(pendingEvents(s).some(row=>row.id===e.id));
 const batch=normalizeFeed({events:[],results:[{event:e.id,winner:'home',home:1,away:0,stats:{corners:{home:4,away:6}}}],coverage:['football']});mergeFeed(s,batch);mergeFeed(s,batch);
 assert.equal(bet.payout,3800);assert.equal(bet.status,'won');
 expireUnresolved(s,other.settlementDeadline+1);assert.equal(missing.status,'void');assert.equal(other.result,'home');assert.equal(s.wallets[group.id].u1.cash,102800);
});
test('detail enrichment is monotonic and conflicts cannot partially mutate results or pay twice',()=>{
 const {s,e}=liveState();settle(s,e.id,{winner:'home',home:1,away:0,players:{[playerId]:{appeared:true,goals:1}}});
 settle(s,e.id,{winner:'home',home:1,away:0,players:{[playerId]:{appeared:true,shots:3}},stats:{corners:{home:4,away:6}}});assert.equal(e.players[playerId].goals,1);assert.equal(e.players[playerId].shots,3);
 assert.throws(()=>settle(s,e.id,{winner:'home',home:1,away:0,stats:{shots:{home:23,away:8},corners:{home:5,away:6}}}));assert(!e.stats.shots,'Validate all overlapping facts before mutation');
 mergeFeed(s,{events:[],results:[{event:e.id,winner:'home',home:1,away:0,stats:{corners:{home:5,away:6}}}],coverage:['football']});assert.equal(e.stats.corners.home,4);assert.equal(s.feed.corrections.length,1);
});
test('stat corrections require every accepted detail and independent voting recomputes wallets',()=>{
 const {s,e,group}=liveState();e.outcomes.corners=1.9;e.marketInfo.corners=statMarket;
 execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:e.id,outcome:'corners',odds:1.9}]});settle(s,e.id,{winner:'home',home:1,away:0,stats:{corners:{home:4,away:6}}});
 assert.throws(()=>execute(s,'u1',{type:'correction',group:group.id,event:e.id,result:{winner:'home',home:1,away:0},reason:'Official corners correction'}),/estatísticas/);
 for(const user of ['u2','u3','u4']){group.members.push(user);s.wallets[group.id][user]={cash:100000,grants:0,rescues:0};}
 const vote=execute(s,'u2',{type:'correction',group:group.id,event:e.id,result:{winner:'home',home:1,away:0,stats:{corners:{home:3,away:6}}},reason:'Official corners correction'});
 execute(s,'u3',{type:'vote',group:group.id,id:vote.id});assert.equal(vote.status,'approved');assert.equal(s.wallets[group.id].u1.cash,99000);
});
test('late player data settles a frozen contract once after the winner is already final',()=>{
 const {s,e,group}=liveState(),bet=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:e.id,outcome:'scorer',odds:2.3}]});
 e.marketInfo.scorer.point=2.5;assert.equal(bet.legs[0].market.point,.5,'Accepted line must not share a mutable source object');
 mergeFeed(s,{events:[],results:[{event:e.id,winner:'home',home:1,away:0}],coverage:['football']});assert.equal(bet.status,'pending');assert(pendingEvents(s).some(row=>row.id===e.id));
 const batch={events:[],results:[{event:e.id,winner:'home',home:1,away:0,players:{[playerId]:{appeared:true,goals:1}}}],coverage:['football']};
 mergeFeed(s,batch);mergeFeed(s,batch);assert.equal(bet.status,'won');assert.equal(bet.payout,2300);assert.equal(s.wallets[group.id].u1.cash,101300);assert(!pendingEvents(s).some(row=>row.id===e.id));
});
test('unresolved player detail expires without changing the known match winner',()=>{
 const {s,e,group}=liveState(),bet=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:e.id,outcome:'scorer',odds:2.3}]});
 settle(s,e.id,{winner:'home',home:1,away:0});expireUnresolved(s,e.settlementDeadline+1);
 assert.equal(bet.status,'void');assert.equal(bet.payout,1000);assert.equal(e.result,'home');assert.equal(s.wallets[group.id].u1.cash,100000);
});
test('free summary parser binds exact event/team/player IDs and complete goal totals',()=>{
 const data=footballSummary(),result=footballPlayers(data,identity);assert.equal(result.players[playerId].goals,1);assert.equal(result.players['espn:111'].appeared,false);assert.equal(result.players['espn:200'].appeared,true);
 assert.equal(footballPlayers(data,{...identity,espn_event_id:'901'}),null);assert.equal(footballPlayers(data,{...identity,home_team_id:'espn.soccer:20'}),null);
 const incomplete=footballSummary();incomplete.keyEvents=[];assert.equal(footballPlayers(incomplete,identity),null);
 const duplicate=footballSummary();duplicate.keyEvents.push(duplicate.keyEvents[0]);assert.equal(footballPlayers(duplicate,identity),null);
});
test('own goals are excluded and extra-time-only substitutes did not play in regulation',()=>{
 const own=footballSummary();own.keyEvents[0].type.type='own-goal';own.keyEvents[0].participants[0].athlete.id='200';own.rosters[0].roster[0].stats.find(s=>s.name==='totalGoals').value=0;own.rosters[1].roster[0].stats.find(s=>s.name==='ownGoals').value=1;
 assert.equal(footballPlayers(own,identity).players['espn:200'].goals,0);
 const aet=footballSummary();aet.header.competitions[0].status={period:4,type:{completed:true,name:'STATUS_FINAL_AET'}};const sub=aet.rosters[0].roster[11];sub.subbedIn=true;sub.stats.find(s=>s.name==='appearances').value=1;sub.stats.find(s=>s.name==='subIns').value=1;
 aet.keyEvents.push({id:'sub',type:{type:'substitution'},team:{id:'10'},period:{number:3},participants:[{athlete:{id:'111'}}]});
 assert.equal(footballPlayers(aet,identity).players['espn:111'].appeared,false);
});
test('player-result contradictions become correction evidence and require independent complete corrections',()=>{
 const {s,e,group}=liveState();execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:e.id,outcome:'scorer',odds:2.3}]});
 settle(s,e.id,{winner:'home',home:1,away:0,players:{[playerId]:{appeared:true,goals:1}}});
 mergeFeed(s,{events:[],results:[{event:e.id,winner:'home',home:1,away:0,players:{[playerId]:{appeared:true,goals:0}}}],coverage:['football']});assert.equal(s.feed.corrections.length,1);assert.equal(e.players[playerId].goals,1);
 assert.throws(()=>execute(s,'u1',{type:'correction',group:group.id,event:e.id,result:{winner:'home',home:1,away:0},reason:'Official scorer correction'}),/participação/);
 for(const user of ['u2','u3','u4']){group.members.push(user);s.wallets[group.id][user]={cash:100000,grants:0,rescues:0};}
 const vote=execute(s,'u2',{type:'correction',group:group.id,event:e.id,result:{winner:'home',home:1,away:0,players:{[playerId]:{appeared:true,goals:0}}},reason:'Official scorer correction'});
 assert(!vote.eligible.includes('u1'));execute(s,'u3',{type:'vote',group:group.id,id:vote.id});assert.equal(vote.status,'approved');assert.equal(s.wallets[group.id].u1.cash,99000);
});
test('ordinary parlays accept mixed markets from different games and reject same-game multiplication',()=>{
 const s=upgradeState(createDemo());
 const bet=execute(s,'u1',{type:'bet',group:'g1',stake:1000,legs:[{event:'e1',outcome:'btts:yes'},{event:'e2',outcome:'double_chance:home_draw'}]});
 settle(s,'e1',{winner:'home',home:2,away:1});settle(s,'e2',{winner:'draw',home:1,away:1});assert.equal(bet.status,'won');assert.equal(bet.payout,2627);
 assert.throws(()=>execute(s,'u1',{type:'bet',group:'g1',stake:1000,legs:[{event:'e3',outcome:'home'},{event:'e3',outcome:'btts:yes'}]}),/Uma seleção/);
});
test('PropLine maps broad football markets and requires stable scorer identities',()=>{
 const now=Date.now(),row={id:'x',...identity,home_team:'Home',away_team:'Away',commence_time:new Date(now+3600000).toISOString(),bookmakers:[{key:'betclic_pt',markets:[{key:'h2h',last_update:new Date(now).toISOString(),outcomes:[{name:'Home',price:100},{name:'Away',price:200},{name:'Draw',price:250}]},...[
  ['both_teams_to_score',[{name:'Yes',price:100},{name:'No',price:-110}]],['double_chance',[{name:'1X',price:-150}]],['draw_no_bet',[{name:'Home',price:-120}]],['correct_score',[{name:'2-1',price:700}]],['totals',[{name:'Over',point:1.5,price:100}],'Home'],['anytime_goal_scorer',[{name:'Fixture Player',price:130,player_id:playerId}]]
 ].map(([key,outcomes,team])=>({key,outcomes,team,last_update:new Date(now).toISOString()}))]}]};
 const event=normalizePropLine([row],[],'soccer_epl').events[0];assert(event.outcomes['btts:yes']);assert(event.outcomes['team_total:home:over:1.5']);assert(event.outcomes['double_chance:home_draw']);assert(event.outcomes['correct_score:2:1']);assert(event.outcomes['player:espn:100:goals:over:0.5']);
 row.bookmakers[0].markets.at(-1).outcomes[0].player_id=null;assert(!Object.values(normalizePropLine([row],[],'soccer_epl').events[0].marketInfo).some(m=>m.kind==='player'));
 assert.equal(selectionLabel(event,'btts:yes'),'Ambas marcam · Sim');
});
test('PropLine preserves stat scope and orientation, excluding periods, suspension and missing identities',()=>{
 const stamp=new Date().toISOString(),row={id:'x',...identity,home_team:'Home',away_team:'Away',commence_time:new Date(Date.now()+3600000).toISOString(),bookmakers:[{key:'betclic_pt',markets:[{key:'h2h',last_update:stamp,outcomes:[{name:'Home',price:100},{name:'Away',price:200},{name:'Draw',price:250}]},...['corners','shots','shots_on_target'].flatMap(stat=>[{key:'total_'+stat,last_update:stamp,outcomes:[{name:'Over',price:100,point:9.5}]},{key:'team_'+stat,team:'Home',last_update:stamp,outcomes:[{name:'Under',price:100,point:4.5}]}])]}]};
 const event=normalizePropLine([row],[],'soccer_epl').events[0];assert.equal(Object.values(event.marketInfo).filter(m=>m.kind==='stat_total').length,6);assert.equal(selectionLabel(event,'stat_total:corners:total:over:9.5'),'Cantos · Mais de 9.5');
 const reversed={...row,home_team:'Away',away_team:'Home',home_team_id:identity.away_team_id,away_team_id:identity.home_team_id,bookmakers:structuredClone(row.bookmakers)};
 const flipped=normalizePropLine([reversed],[],'soccer_epl',[event]).events[0];assert(flipped.marketInfo['stat_total:shots:home:under:4.5'],'Quote team name must follow the frozen orientation');
 const result=normalizePropLine([],[{...reversed,status:'final',home_score:0,away_score:1}],'soccer_epl',[event],'betclic_pt',{x:{home:0,away:1,stats:{corners:{home:6,away:4}}}}).results[0];assert.deepEqual(result.stats.corners,{home:4,away:6});
 row.bookmakers[0].markets[1].period='1H';row.bookmakers[0].markets[2].suspended_at=stamp;assert.equal(Object.values(normalizePropLine([row],[],'soccer_epl').events[0].marketInfo).length,4);
 delete row.home_team_id;assert(!Object.values(normalizePropLine([row],[],'soccer_epl').events[0].marketInfo).some(m=>m.kind==='stat_total'));
});
test('accepted stat-only obligations keep the free summary path after the board is withdrawn',async t=>{
 const {e}=liveState();e.result='home';e.statResultsRequired=true;e.marketInfo={};e.start=Date.now()-3600000;
 const calls=[];t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response(JSON.stringify(String(url).includes('site.api.espn.com')?statSummary():String(url).includes('/scores')?[{id:'x',...identity,status:'final',home_team:'Home',away_team:'Away',home_score:1,away_score:0}]:[]));});
 const batch=await fetchPropLine({proplineKey:'test-only',proplineLeagues:['soccer_epl'],pendingEvents:[e],knownEvents:[e]},{});
 assert.deepEqual(batch.results[0].stats.corners,{home:4,away:6});assert.equal(calls.filter(url=>url.includes('summary')).length,1);assert(!calls.some(url=>/\/results|\/sgp/.test(url)));
});
test('feed validates new market families and preserves player evidence through normalization',()=>{
 const {e}=liveState(),raw={coverage:['football'],events:[e],results:[{event:e.id,winner:'home',home:1,away:0,players:{[playerId]:{appeared:true,goals:1}}}]};
 const normalized=normalizeFeed(raw);assert.deepEqual(normalized.events[0].marketInfo.scorer,playerMarket);assert.equal(normalized.results[0].players[playerId].goals,1);
});
test('pending scorers use the free identity-bound summary after final score, never paid grading',async t=>{
 const {e}=liveState();e.result='home';e.playerResultsRequired=true;e.start=Date.now()-3600000;
 // Simulate the bookmaker withdrawing the scorer board after acceptance.
 e.marketInfo={};
 const score={id:'x',...identity,status:'final',home_team:'Home',away_team:'Away',home_score:1,away_score:0},calls=[],usage={};
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));if(String(url).includes('site.api.espn.com')){assert.equal(usage.regulation.used,1,'Reserve before the summary read');return new Response(JSON.stringify(statSummary()));}return new Response(JSON.stringify(String(url).includes('/scores')?[score]:[]));});
 const batch=await fetchPropLine({proplineKey:'test-only',proplineLeagues:['soccer_epl'],pendingEvents:[e],knownEvents:[e]},usage);
 assert.equal(batch.results[0].players[playerId].goals,1);assert.equal(batch.results[0].stats.corners.home,4);assert(calls.some(url=>url.includes('summary?event=900')));assert(!calls.some(url=>/\/results|\/bets\/settle|\/sgp/.test(url)));
});
test('live quote activation requests broad markets, preserves book/source IDs and removes unsolicited disabled quotes',async t=>{
 const stamp=new Date().toISOString(),row={id:'x',...identity,home_team:'Home',away_team:'Away',commence_time:new Date(Date.now()+3600000).toISOString(),bookmakers:[{key:'betclic_pt',markets:[{key:'h2h',last_update:stamp,outcomes:[{name:'Home',price:100},{name:'Away',price:200},{name:'Draw',price:250}]},{key:'anytime_goal_scorer',last_update:stamp,outcomes:[{name:'Fixture Player',price:130,player_id:playerId}]}]}]},calls=[];
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response(JSON.stringify(String(url).includes('/scores')?[]:[row]));});
 const config={provider:'propline',proplineKey:'test-only',proplineLeagues:['soccer_epl'],extendedMarkets:true};
 const enabled=await fetchBatch(config,{});assert.equal(enabled.events[0].providerBook,'betclic_pt');assert.equal(enabled.events[0].providerEspnEventId,'900');assert(Object.values(enabled.events[0].marketInfo).some(m=>m.kind==='player'));assert(calls.some(url=>url.includes('anytime_goal_scorer')));
 calls.length=0;const disabled=await fetchBatch({...config,extendedMarkets:false},{});assert(!Object.values(disabled.events[0].marketInfo).some(m=>m.kind==='player'));assert(!calls.some(url=>url.includes('anytime_goal_scorer')));
 row.bookmakers[0].markets[1].outcomes[0].last_seen_at=new Date(Date.now()-60000).toISOString();assert(!Object.values(normalizePropLine([row],[],'soccer_epl').events[0].marketInfo).some(m=>m.kind==='player'));
});
test('real-schema odds join the free ID crosswalk before exposing scorer/stat contracts',async t=>{
 const stamp=new Date().toISOString(),row={id:'x',home_team_id:identity.home_team_id,away_team_id:identity.away_team_id,home_team:'Home',away_team:'Away',commence_time:new Date(Date.now()+3600000).toISOString(),bookmakers:[{key:'bovada',markets:[{key:'h2h',last_update:stamp,outcomes:[{name:'Home',price:100},{name:'Away',price:200},{name:'Draw',price:250}]},{key:'anytime_goal_scorer',last_update:stamp,outcomes:[{name:'Fixture Player',price:130,player_id:playerId}]},{key:'total_corners',last_update:stamp,outcomes:[{name:'Over',point:9.5,price:100}]}]}]},usage={},calls=[];
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));if(String(url).endsWith('/ids')){assert(usage.propline.used>0);return new Response(JSON.stringify([{id:'x',...identity}]));}return new Response(JSON.stringify(String(url).includes('/scores')?[]:[row]));});
 const config={provider:'propline',proplineKey:'test-only',proplineBook:'bovada',proplineLeagues:['soccer_epl'],extendedMarkets:true};
 const batch=await fetchBatch(config,usage);assert.equal(batch.events[0].providerEspnEventId,'900');assert(Object.values(batch.events[0].marketInfo).some(m=>m.kind==='player'));assert(Object.values(batch.events[0].marketInfo).some(m=>m.kind==='stat_total'));assert.equal(batch.marketCoverage.book,'bovada');assert.equal(batch.marketCoverage.leagues[0].available.players,1);assert.equal(batch.marketCoverage.leagues[0].offeredPlayers,1);assert.equal(batch.marketCoverage.leagues[0].available.stats,1);assert(!JSON.stringify(batch.marketCoverage).includes('test-only'));
 const {s,group}=liveState();s.events=[];mergeFeed(s,batch);assert.equal(s.feed.marketCoverage.leagues[0].available.players,1);const event=s.events[0],bet=execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'player:espn:100:goals:over:0.5',odds:2.3}]});
 await fetchBatch({...config,knownEvents:[event]},usage);assert.equal(calls.filter(url=>url.endsWith('/ids')).length,1,'Cache the league ID map instead of spending a request every refresh');
 event.start=Date.now()-3600000;usage.propline.scoreAt={};
 t.mock.method(globalThis,'fetch',async url=>{calls.push(String(url));return new Response(JSON.stringify(String(url).includes('site.api.espn.com')?footballSummary():String(url).includes('/scores')?[{id:'x',...identity,status:'final',home_score:1,away_score:0}]:[]));});
 mergeFeed(s,await fetchBatch({...config,knownEvents:[event]},usage,[event]));assert.equal(bet.status,'won');assert.equal(bet.payout,2300);
 assert(!calls.some(url=>/\/results|\/sgp/.test(url)));
});
test('missing, conflicting or exhausted crosswalk data preserves ordinary quotes and withholds unsafe props',async t=>{
 const stamp=new Date().toISOString(),row={id:'x',home_team_id:identity.home_team_id,away_team_id:identity.away_team_id,home_team:'Home',away_team:'Away',commence_time:new Date(Date.now()+3600000).toISOString(),bookmakers:[{key:'bovada',markets:[{key:'h2h',last_update:stamp,outcomes:[{name:'Home',price:100},{name:'Away',price:200},{name:'Draw',price:250}]},{key:'anytime_goal_scorer',last_update:stamp,outcomes:[{name:'Fixture Player',price:130,player_id:playerId}]}]}]},config={provider:'propline',proplineKey:'test-only',proplineBook:'bovada',proplineLeagues:['soccer_epl'],extendedMarkets:true};
 for(const ids of [[],[{id:'x',...identity,home_team_id:identity.away_team_id,away_team_id:identity.home_team_id}],[{id:'x',...identity},{id:'y',...identity,merged_from_event_ids:['x'],espn_event_id:'901'}]]){
  t.mock.method(globalThis,'fetch',async url=>new Response(JSON.stringify(String(url).includes('/scores')?[]:String(url).endsWith('/ids')?ids:[row])));
  const batch=await fetchBatch(config,{});assert(batch.events[0].outcomes.home);assert(!Object.values(batch.events[0].marketInfo).some(m=>m.kind==='player'));assert.equal(batch.marketCoverage.leagues[0].missingMatchIds,1);assert.equal(batch.marketCoverage.leagues[0].available.players,0);
 }
 let idCalls=0;t.mock.method(globalThis,'fetch',async url=>{if(String(url).endsWith('/ids')){idCalls++;return new Response('{}',{status:503});}return new Response(JSON.stringify(String(url).includes('/scores')?[]:[row]));});
 const failure=await fetchBatch(config,{});assert(failure.events[0].outcomes.home);assert(failure.error);assert.equal(idCalls,1);
 const usage={propline:{day:new Date().toISOString().slice(0,10),used:0,oddsUsed:0,verified:['soccer_epl'],scoreAt:{}}};
 await fetchBatch({...config,proplineBudget:2},usage);assert.equal(idCalls,1,'ID discovery must not consume the result reserve');
});
test('connection coverage distinguishes absent quotes, missing identities and stale player prices',async()=>{
 const row={league:'soccer_epl',fixtures:1,available:{result:3,goals:2,players:0,stats:0},offeredPlayers:0,missingPlayerIds:0,missingMatchIds:0,stalePlayers:0},data={group:{demo:false,host:'u1'},user:'u1',config:{feed:true,tennis:false},events:[],feed:{marketCoverage:{book:'bovada',extended:true,at:Date.now(),budget:900,leagues:[row]},usage:{propline:{day:'2026-11-16',used:42}}}};
 let html;const context={data,modal(title,value){html=value;}};
 await accountAction('connections',null,context);assert(html.includes('Mercados · Bovada'));assert(html.includes('Resultado: 3'));assert(html.includes('não enviou cotações de jogadores'));assert(html.includes('42 / 900'));
 row.offeredPlayers=2;row.missingPlayerIds=2;row.missingMatchIds=1;await accountAction('connections',null,context);assert(html.includes('falta confirmar a identidade'));assert(html.includes('jogador em 2 cotações; encontro em 1'));
 row.missingPlayerIds=0;row.missingMatchIds=0;row.stalePlayers=2;await accountAction('connections',null,context);assert(html.includes('recebidas estão desatualizadas'));
 data.feed.marketCoverage.extended=false;await accountAction('connections',null,context);assert(html.includes('adicionais estavam desativados'));
 data.feed.marketCoverage.book='<img src=x>';await accountAction('connections',null,context);assert(html.includes('&lt;img src=x&gt;'));assert(!html.includes('<img src=x>'));
});
test('throttled feed refresh does not report that new data was fetched',async()=>{
 let message,refreshed=false;await accountAction('syncFeed',null,{data:{},api:async()=>({ok:true,throttled:true}),refresh:async()=>{refreshed=true;},sheet:{close(){}},notify(value){message=value;}});assert(refreshed);assert(message.includes('12 minutos'));assert(!message.includes('atualizado'));
});
test('missing ESPN metadata on subsequent odds does not withdraw a known ordinary market',()=>{
 const stamp=new Date().toISOString(),row={id:'x',home_team:'Home',away_team:'Away',home_team_id:identity.home_team_id,away_team_id:identity.away_team_id,commence_time:new Date(Date.now()+3600000).toISOString(),bookmakers:[{key:'betclic_pt',markets:[{key:'h2h',last_update:stamp,outcomes:[{name:'Home',price:100},{name:'Away',price:200},{name:'Draw',price:250}]}]}]};
 const {e}=liveState();const event=normalizePropLine([row],[],'soccer_epl',[e]).events[0];assert(event);assert.equal(event.providerEspnEventId,'900');assert(event.outcomes.home);
 assert.equal(normalizePropLine([{...row,espn_event_id:'901'}],[],'soccer_epl',[e]).events.length,0,'An actual ID contradiction still closes the quote');
});
test('each quote keeps its own freshness and withdrawal closes every selection',()=>{
 const now=Date.now(),stamp=new Date(now).toISOString(),old=new Date(now-3600000).toISOString(),row={id:'x',...identity,home_team:'Home',away_team:'Away',commence_time:new Date(now+3600000).toISOString(),bookmakers:[{key:'betclic_pt',markets:[{key:'h2h',last_update:stamp,outcomes:[{name:'Home',price:100},{name:'Away',price:200},{name:'Draw',price:250}]},{key:'both_teams_to_score',last_update:old,outcomes:[{name:'Yes',price:100}]}]}]};
 const {s,group}=liveState();s.events=[];mergeFeed(s,normalizeFeed(normalizePropLine([row],[],'soccer_epl')));const event=s.events[0];
 assert.equal(event.updated,Date.parse(old),'Keep the conservative legacy timestamp for older handlers');
 execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'home',odds:2}]});
 assert.throws(()=>execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'btts:yes',odds:2}]}),/desatualizadas/);
 const winner=marketContent(event,[],'result'),goals=marketContent(event,[],'goals');assert(!winner.includes('disabled'));assert(!goals.includes('disabled'));assert(goals.includes('confirmação automática antes de apostar'));
 mergeFeed(s,{events:[],results:[],coverage:['football'],invalidated:[event.id]});assert.throws(()=>execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'home',odds:2}]}),/desatualizadas/);
 const invalid=normalizePropLine([row],[],'soccer_epl').events[0];invalid.quoteUpdated.home=Date.now()+120000;assert.throws(()=>normalizeFeed({events:[invalid],results:[],coverage:['football']}),/cotação/);
 row.bookmakers[0].markets[0].last_update=old;row.bookmakers[0].markets[1].last_update=stamp;mergeFeed(s,normalizeFeed(normalizePropLine([row],[],'soccer_epl')));
 execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'btts:yes',odds:2}]});assert.throws(()=>execute(s,'u1',{type:'bet',group:group.id,stake:1000,legs:[{event:event.id,outcome:'home',odds:2}]}),/desatualizadas/);
});
