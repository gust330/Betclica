import {normalizeKalshiEvent,normalizeKalshiResult} from './kalshi.js';

const base='https://external-api.kalshi.com/trade-api/v2';
const tours=['KXATPMATCH','KXWTAMATCH'];
const check=(ok,message)=>{if(!ok)throw new Error(message);};
export function commandTennisEvents(state,command){
 const c=command;let ids=[];
 if(c.type==='bet')ids=Array.isArray(c.legs)?c.legs.map(l=>l?.event):[];
 if(c.type==='challenge')ids=[c.event];
 if(c.type==='pool')ids=Array.isArray(c.events)?c.events:[];
 if(c.type==='accept')ids=[state.challenges.find(v=>v.id===c.id&&v.group===c.group)?.event];
 if(c.type==='enter')ids=state.pools.find(p=>p.id===c.id&&p.group===c.group)?.events||[];
 return [...new Set(ids)].map(id=>state.events.find(e=>e.id===id)).filter(e=>e?.provider==='kalshi');
}
export function validateTennisEntry(state,command,enabled,checked=false){
 const events=commandTennisEvents(state,command);if(!events.length)return;
 if(!enabled)throw new Error('Novas entradas de ténis estão suspensas.');
 if(!checked)throw Object.assign(new Error('Verificação de ténis necessária.'),{tennisPreflight:true,ids:events.map(e=>e.id)});
 if(events.some(e=>e.result||e.start<=Date.now()+60000||!e.preflightAt||Date.now()-e.preflightAt>=30000||!e.updated))throw Object.assign(new Error('Não foi possível confirmar o encontro e as odds de ténis. Atualiza os dados e revê a seleção.'),{status:409,reason:'tennis_unavailable',retryable:false});
}
export function sameTennisContract(a,b){
 return a?.provider==='kalshi'&&b?.provider==='kalshi'&&a.id===b.id&&a.providerEventId===b.providerEventId&&a.milestoneId===b.milestoneId&&a.tennisRule===b.tennisRule&&['home','away'].every(side=>a.contracts?.[side]?.ticker===b.contracts?.[side]?.ticker&&a.contracts?.[side]?.participant===b.contracts?.[side]?.participant&&a.contracts?.[side]?.rulesHash===b.contracts?.[side]?.rulesHash);
}
// The daily budget is an operator cap, not a promise about public API limits.
// All callers hold the shared feed lease and reserve usage before each HTTP read.
function client(config,usage,maxRequests){
 const budget=config.kalshiBudget??5000;
 check(Number.isSafeInteger(budget)&&budget>=10&&budget<=20000,'Orçamento de ténis inválido (10–20000).');
 const day=new Date().toISOString().slice(0,10);
 if(usage.kalshi?.day!==day){const old=usage.kalshi||{};usage.kalshi={day,used:0,quoteUsed:0,cursors:old.cursors||{},tour:old.tour||0,retryAt:old.retryAt||0,failures:old.failures||0};}
 const u=usage.kalshi;u.resultAt??={};let requests=0;
 const save=()=>config.reserve?.(usage);
 const available=(quote=false)=>requests<maxRequests&&u.used<budget&&(!quote||u.quoteUsed<Math.floor(budget*.6))&&!(u.retryAt>Date.now())&&!(config.deadline&&Date.now()+5500>config.deadline);
 async function read(path,quote=false){
  check(available(quote),'Ténis temporariamente indisponível: orçamento, espera ou prazo.');
  requests++;u.used++;if(quote)u.quoteUsed++;await save();
  try{
   const r=await fetch(base+path,{signal:AbortSignal.timeout(5000),headers:{Accept:'application/json'}});
   if(r.status===404)return null;
   if(!r.ok){const retry=r.headers.get('Retry-After'),seconds=Number(retry),date=Date.parse(retry);const delay=retry&&Number.isFinite(seconds)?seconds*1000:Number.isFinite(date)?date-Date.now():0;u.failures=Math.min(10,(u.failures||0)+1);u.retryAt=Date.now()+Math.min(3600000,Math.max(delay,1000*2**u.failures));await save();throw new Error('Fonte de ténis indisponível.');}
   if(quote){const age=r.headers.get('Age');check(age===null||/^\d+$/.test(age)&&Number(age)<=30,'Resposta de ténis em cache demasiado antiga.');}
   const text=await r.text();check(Buffer.byteLength(text)<=3000000,'Resposta de ténis demasiado grande.');
   const value=JSON.parse(text);u.failures=0;await save();return value;
  }catch(error){if(!u.retryAt||u.retryAt<=Date.now()){u.failures=Math.min(10,(u.failures||0)+1);u.retryAt=Date.now()+Math.min(900000,1000*2**u.failures);await save();}throw error;}
 }
 return {u,read,available,save};
}
async function quote(c,event,old,observedAt){
 const response=await c.read('/milestones?'+new URLSearchParams({related_event_ticker:event.event_ticker,limit:'2'}),true);
 if(!Array.isArray(response?.milestones)||response.milestones.length!==1||response.cursor)return null;
 const milestone=response.milestones[0];if(old&&milestone.id!==old.milestoneId)return null;
 if(typeof milestone.id!=='string'||!/^[a-f0-9-]{36}$/i.test(milestone.id))return null;
 const live=await c.read('/live_data/milestone/'+encodeURIComponent(milestone.id),true);
 const parsed=normalizeKalshiEvent(event,milestone,live?.live_data,observedAt);
 return parsed&&(!old||sameTennisContract(old,parsed))?parsed:null;
}
export async function preflightKalshi(config,usage,events){
 const c=client(config,usage,48),batch={events:[],results:[],coverage:[],invalidated:[]};
 for(const old of events){
  // Shared short observation cache coalesces friend entries across instances.
  if(old.preflightAt>Date.now()-10000&&old.updated>Date.now()-10000)continue;
  try{
   const observedAt=Date.now(),rows=[];for(const side of ['home','away']){const r=await c.read('/markets/'+encodeURIComponent(old.contracts[side].ticker),true);if(!r?.market)throw new Error('Contrato indisponível.');rows.push(r.market);}
   const event=await quote(c,{event_ticker:old.providerEventId,series_ticker:tours.find(t=>old.providerEventId.startsWith(t+'-')),markets:rows},old,observedAt);
   if(event)batch.events.push({...event,preflightAt:event.updated});else batch.invalidated.push(old.id);
  }catch{batch.invalidated.push(old.id);}
 }
 return batch;
}
export async function fetchKalshi(config,usage,pending=[]){
 const c=client(config,usage,16),batch={events:[],results:[],coverage:[],invalidated:[],oddsPaused:false};
 const due=pending.filter(e=>e.provider==='kalshi'&&!e.result&&e.start<=Date.now()&&Date.now()-(c.u.resultAt[e.id]||0)>=900000).sort((a,b)=>(c.u.resultAt[a.id]||0)-(c.u.resultAt[b.id]||0));
 // Accepted liabilities keep their original contract IDs even after discovery disappears.
 for(const event of due){
  if(!c.available())break;
  c.u.resultAt[event.id]=Date.now();await c.save();
  try{
   const rows=[];for(const side of ['home','away']){const ticker=encodeURIComponent(event.contracts[side].ticker);let r=await c.read('/markets/'+ticker);if(!r)r=await c.read('/historical/markets/'+ticker);if(r?.market)rows.push(r.market);}
   const result=normalizeKalshiResult(event,rows);if(result)batch.results.push(result);
  }catch{batch.error='Resultados de ténis por confirmar.';}
 }
 // Check both tours every refresh so the smallest catalogue stays within15-minute expiry.
 // Rotate priority when accepted results, provider quota or the deadline limit capacity.
 if(config.kalshi){
  const first=c.u.tour%2;c.u.tour=(first+1)%2;await c.save();
  for(const tour of [tours[first],tours[1-first]]){
   if(!c.available(true)){batch.oddsPaused=true;break;}
   try{
    const params=new URLSearchParams({series_ticker:tour,status:'open',with_nested_markets:'true',limit:'3'});if(c.u.cursors[tour])params.set('cursor',c.u.cursors[tour]);
    const observedAt=Date.now(),response=await c.read('/events?'+params,true);check(Array.isArray(response?.events)&&response.events.length<=3,'Lista de ténis inválida.');
    // Advance only past processed rows, retaining the page when the deadline interrupts it.
    let complete=true;
    for(const native of response.events){if(native.series_ticker!==tour)continue;if(!c.available(true)){complete=false;batch.oddsPaused=true;break;}const old=config.knownEvents?.find(e=>e.id==='kalshi:'+native.event_ticker);const e=await quote(c,native,old,observedAt);if(e)batch.events.push(e);else if(old)batch.invalidated.push(old.id);}
    if(complete)c.u.cursors[tour]=typeof response.cursor==='string'&&response.cursor.length<=2000?response.cursor:'';
    await c.save();batch.coverage=['tennis'];
   }catch{batch.error='Ténis parcialmente indisponível; entradas exigem nova confirmação da fonte.';batch.oddsPaused=true;}
  }
 }
 // Drop old poll timestamps without dropping unresolved liabilities.
 const kept=new Set(pending.map(e=>e.id));for(const id of Object.keys(c.u.resultAt))if(!kept.has(id))delete c.u.resultAt[id];await c.save();
 return batch;
}
