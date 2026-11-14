export const players=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
export const milestoneId='33333333-3333-4333-8333-333333333333';
export const ticker='KXATPMATCH-FIXTURE';
export function nativeFixture(now=Date.now()){
 return {event:{event_ticker:ticker,series_ticker:'KXATPMATCH',markets:players.map((id,i)=>({ticker:ticker+'-'+i,event_ticker:ticker,market_type:'binary',status:'active',yes_sub_title:['Player One','Player Two'][i],yes_ask_dollars:['0.6200','0.3800'][i],yes_ask_size_fp:'100.00',custom_strike:{tennis_competitor:id},rules_primary:'Synthetic fixture: match winner, including a retirement after start.',rules_secondary:'Synthetic fixture: fair-price cancellation before start.'}))},milestone:{id:milestoneId,type:'tennis_tournament_singles',start_date:new Date(now+3600000).toISOString(),details:{tour:'ATP',main_game_event_ticker:ticker,first_competitor_id:players[0],second_competitor_id:players[1],tournament_name:'ATP Fixture'}},live:{milestone_id:milestoneId,type:'tennis_tournament_singles',details:{status:'not_started',competitor1_id:players[0],competitor2_id:players[1]}}};
}
export function nativeFetch(f,handler){
 const calls=[];
 const fetch=async input=>{
  const url=new URL(input);calls.push(url.pathname+url.search);
  if(url.origin!=='https://external-api.kalshi.com')throw new Error('Unexpected provider');
  const override=await handler?.(url,calls);if(override)return override;
  if(url.pathname.endsWith('/events'))return Response.json({events:[f.event],cursor:''});
  if(url.pathname.endsWith('/milestones'))return Response.json({milestones:[f.milestone],cursor:''});
  if(url.pathname.includes('/live_data/'))return Response.json({live_data:f.live});
  if(url.pathname.includes('/markets/')){const market=f.event.markets.find(m=>m.ticker===decodeURIComponent(url.pathname.split('/').at(-1)));return Response.json({market}, {status:market?200:404});}
  throw new Error('Unexpected endpoint '+url.pathname);
 };
 return {fetch,calls};
}
