import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {createDemo,execute,snapshot,settle,expireChallenges,expireUnresolved,needsResultExpiry,pendingEvents,messagePage,ledgerPage,seasonHistory,activityPage,expireCasino,needsCasinoExpiry} from './engine.js';
import {upgradeState,createGroup,joinGroup,rotateInvite,startNextSeason,saveProfile,publicUser} from './leagues.js';
import {Auth,verifyGoogleToken,sendLoginEmail} from './auth.js';
import {fetchBatch,mergeFeed} from './feed.js';
import {publicCasinoRound} from './casino.js';
import {createSqliteStore,createPostgresStore} from './storage.js';
import {executeOnce,pruneOperations} from './operations.js';
import {accountData,removeAccount,accountForId,activeMembers} from './accounts.js';
import {supportsBetting} from '../public/markets.js';
import {configuredCompetitions,canonicalCompetition,DEFAULT_COMPETITIONS} from '../public/competitions.js';

export function initialState(demo=true){
 const s=createDemo();if(demo){execute(s,'u3',{type:'challenge',group:'g1',stake:2000,event:'e1',outcome:'away'});const p=execute(s,'u2',{type:'pool',group:'g1',title:'O pote do clássico',format:'match',events:['e1'],entry:1000});execute(s,'u2',{type:'enter',group:'g1',id:p.id,stake:1500,picks:[{event:'e1',outcome:'home'}]});execute(s,'u4',{type:'enter',group:'g1',id:p.id,stake:2000,picks:[{event:'e1',outcome:'away'}]});}
 else{for(const key of ['users','groups','events','bets','challenges','pools','messages','ledger','votes','boosts'])s[key]=[];s.wallets={};}return upgradeState(s);
}
function secureEqual(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
function json(res,status,data){const encoded=JSON.stringify(data);if(res.crashTiming){const {started,values}=res.crashTiming;values[res.crashTiming.cashout?'cashout_total':'server_total']=performance.now()-started;res.setHeader('Server-Timing',Object.entries(values).filter(([,value])=>Number.isFinite(value)).map(([key,value])=>key+';dur='+value.toFixed(2)).join(', '));}res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(encoded);}
function redirect(res,url){res.writeHead(302,{Location:url,'Cache-Control':'no-store'});res.end();}
async function body(req){if(req.body!==undefined){const parsed=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||Buffer.byteLength(JSON.stringify(parsed))>32768)throw new Error('Pedido inválido.');return parsed;}let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>32768)throw new Error('Pedido demasiado grande.');}const parsed=JSON.parse(text||'{}');if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('Pedido inválido.');return parsed;}
export async function createApplication({env=process.env,store:providedStore,defer}={}){
 const root=resolve(import.meta.dirname,'..'),cloud=!!env.VERCEL,production=env.NODE_ENV==='production'||cloud;
 const port=Number(env.PORT||4173),host=env.HOST||'127.0.0.1';
 const domain=env.VERCEL_ENV==='preview'?env.VERCEL_URL:env.VERCEL_PROJECT_PRODUCTION_URL||env.VERCEL_URL;
 const origin=new URL(env.PUBLIC_ORIGIN||(domain?'https://'+domain:`http://127.0.0.1:${port}`)).origin;
 if(production&&(!origin.startsWith('https://')||!env.AUTH_SECRET||env.AUTH_SECRET.length<32))throw new Error('Produção exige origem HTTPS e AUTH_SECRET estável com32 caracteres.');
 if(cloud&&!env.DATABASE_URL&&!providedStore)throw new Error('DATABASE_URL é obrigatório no Vercel.');
 const supportEmail=String(env.SUPPORT_EMAIL||'').trim();if(supportEmail&&(supportEmail.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(supportEmail)))throw new Error('SUPPORT_EMAIL deve ser um email válido.');
 let store=providedStore,secret=env.AUTH_SECRET;
 if(!store){if(env.DATABASE_URL){store=await createPostgresStore(env.DATABASE_URL);}
 else{const dir=env.BANCADA_DATA_DIR||resolve(root,'data');mkdirSync(dir,{recursive:true});store=await createSqliteStore(resolve(dir,'bancada.sqlite'),initialState());await store.mutate(upgradeState);const secretFile=resolve(dir,'auth-secret');if(!secret&&!existsSync(secretFile))writeFileSync(secretFile,randomBytes(48).toString('hex'),{mode:0o600});secret||=readFileSync(secretFile,'utf8');}}
 if(!secret||secret.length<32)throw new Error('AUTH_SECRET estável é obrigatório com base de dados remota.');
 const auth=new Auth(store.db,{secret,send:sendLoginEmail});await auth.ready;
 const demoAllowed=!production&&env.ALLOW_DEMO!=='0';
 const feedConfig={extendedMarkets:env.EXTENDED_MARKETS==='1',url:env.SPORTS_FEED_URL,token:env.SPORTS_FEED_TOKEN,key:env.ODDS_API_KEY,budget:Number(env.ODDS_MONTHLY_BUDGET||450),leagues:env.ODDS_API_SPORTS?.split(',').map(s=>s.trim()),provider:env.SPORTS_PROVIDER||(env.PROPLINE_API_KEY?'propline':'odds-api'),proplineKey:env.PROPLINE_API_KEY,proplineBudget:Number(env.PROPLINE_DAILY_BUDGET||900),proplineLeagues:configuredCompetitions(env.PROPLINE_SPORTS),proplineBook:env.PROPLINE_BOOKMAKER||'betclic_pt'};
 if(!['propline','odds-api'].includes(feedConfig.provider))throw new Error('SPORTS_PROVIDER inválido.');
 const configured=!!(feedConfig.url||(feedConfig.provider==='propline'?feedConfig.proplineKey:feedConfig.key));
 const quoteRefresh=!!(feedConfig.provider==='propline'&&feedConfig.proplineKey&&!feedConfig.url);
 function quoteCompetition(state,focus){
  const group=state.groups.find(g=>g.id===focus.group),event=state.events.find(e=>e.id===focus.event);
  const deny=()=>{throw Object.assign(new Error('Cotações indisponíveis para este encontro.'),{reason:'quote_unavailable'});};
  accountForId(state,focus.user);
  if(!quoteRefresh||!group||group.demo||!group.members.includes(focus.user)||group.end<=Date.now()||!event||!supportsBetting(event)||event.demo||event.provider!=='propline'||event.result||event.start<=Date.now()||event.settlementDeadline&&(event.start>=event.settlementDeadline||Date.now()>=event.settlementDeadline))deny();
  if(!(feedConfig.proplineLeagues||DEFAULT_COMPETITIONS).map(canonicalCompetition).includes(event.providerSport))deny();
  return event.providerSport;
 }
 const config=()=>({crashRealtime:env.CRASH_REALTIME!=='0',google:!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET),email:!!(env.RESEND_API_KEY&&env.EMAIL_FROM),demo:demoAllowed,feed:configured,quoteRefresh,extendedMarkets:feedConfig.extendedMarkets,production,origin,supportEmail});
 const cookie=token=>`betclica=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${production?'; Secure':''}`;
 async function login(res,old,user,demo){await auth.logout(old);res.setHeader('Set-Cookie',cookie(await auth.createSession(user,demo)));}
 async function syncFeed(focus){
  const lease=await store.acquireLease('feed',120000);if(!lease)return {ok:true,busy:true};
  let startedAt;
  try{
   await auth.pruneLimits();
   let current=(await store.mutate(s=>{expireChallenges(s);expireUnresolved(s);expireCasino(s);pruneOperations(s);},lease)).state;
   const proplineFocus=focus?quoteCompetition(current,focus):undefined;
   if(!configured)return {ok:true,configured:false};
   if(!focus&&Date.now()-(current.feed.attempt||0)<720000)return {ok:true,throttled:true};
   startedAt=Date.now();await store.mutate(s=>{if(!focus)s.feed.attempt=startedAt;s.feed.refresh={startedAt,expiresAt:startedAt+120000,finishedAt:null,league:proplineFocus||null,...focus?.requestId?{requestId:focus.requestId}:{}};},lease);
   const usage=structuredClone(current.feed.usage||{});
   const onPrimary=async primary=>{await store.mutate(s=>{s.feed.usage=structuredClone(usage);mergeFeed(s,primary);},lease);};
   const batch=await fetchBatch({...feedConfig,proplineFocus,onPrimary,knownEvents:current.events.filter(e=>!e.demo),deadline:Date.now()+40000,reserve:async value=>{await store.mutate(s=>{s.feed.usage=structuredClone(value);},lease);}},usage,pendingEvents(current));
   await store.mutate(s=>{s.feed.usage=usage;mergeFeed(s,batch);s.feed.refresh.finishedAt=Date.now();if(focus)s.feed.refresh.outcome=batch.quoteRefresh;},lease);return {ok:true,configured:true,...focus?{refresh:batch.quoteRefresh}:{} };
  }catch(error){if(error.reason==='quote_unavailable')throw error;await store.mutate(s=>{s.feed.configured=configured;s.feed.error='Sincronização indisponível: verifica cobertura, chave e orçamento. As odds antigas não aceitam entradas.';if(s.feed.refresh?.startedAt===startedAt){s.feed.refresh.finishedAt=Date.now();s.feed.refresh.outcome={status:'unavailable'};}},lease).catch(()=>{});return {ok:false,error:'Sincronização indisponível.'};}
  finally{await store.releaseLease(lease.name,lease.token);}
 }
 async function maintenance(){await auth.pruneLimits();await store.mutate(s=>{expireChallenges(s);expireUnresolved(s);expireCasino(s);pruneOperations(s);});}
 const allowedOrigins=req=>new Set(production?[req.headers.host===new URL(origin).host?origin:'https://'+env.VERCEL_URL]:[origin,`http://localhost:${port}`,`http://127.0.0.1:${port}`]);
 const allowsOrigin=req=>allowedOrigins(req).has(req.headers.origin);
 async function handler(req,res,{onCashoutCommitted}={}){
  let state;const started=performance.now(),timings={};
  if(req.url.startsWith('/api/casino/'))res.crashTiming={started,values:timings};
  async function mutate(fn){const begin=performance.now(),r=await store.mutate(fn,undefined,timings);timings.mutation=performance.now()-begin;state=r.state;return r.result;}
  async function accountFor(email,google){return mutate(s=>{let user=google?s.users.find(u=>u.googleSub===google.sub):s.users.find(u=>u.email===email);if(!user&&google){user=s.users.find(u=>u.email===email);if(user&&!email.endsWith('@gmail.com')&&!google.hd)throw new Error('Inicia sessão por email para usar esta conta.');}if(!user){user={id:randomUUID(),email,name:String(google?.name||email.split('@')[0]).slice(0,40),color:'lime',joined:Date.now()};user.initials=[...user.name].slice(0,2).join('').toUpperCase();s.users.push(user);}if(google)user.googleSub=google.sub;return user.id;});}
  function myGroups(session){return state.groups.filter(g=>g.members.includes(session.user)&&!!g.demo===!!session.demo).map(g=>({id:g.id,name:g.name,members:activeMembers(state,g),host:g.host,demo:g.demo,season:g.season,end:g.end}));}
  function requireSession(session){if(!session){const e=new Error('Inicia sessão para continuar.');e.status=401;throw e;}}
  function getSnapshot(session,id){const g=state.groups.find(g=>g.id===id);if(!g||!!g.demo!==!!session.demo)throw new Error('Liga não encontrada.');const r=snapshot(state,session.user,id);r.account={...publicUser(state.users.find(u=>u.id===session.user)),demo:!!session.demo};r.config=config();return r;}

 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
 const clientIP=cloud?String(req.headers['x-vercel-forwarded-for']||'unknown').split(',')[0].trim():req.socket?.remoteAddress||'local';
 const allowedHosts=new Set([new URL(origin).host,...cloud&&env.VERCEL_URL?[env.VERCEL_URL]:[],...!production?[`127.0.0.1:${port}`,`localhost:${port}`]:[]]);
 if(!allowedHosts.has(req.headers.host))return json(res,403,{error:'Host não autorizado.'});
 try{
 const url=new URL(req.url,origin);
 if(production&&req.headers.host!==new URL(origin).host&&['GET','HEAD'].includes(req.method)&&(url.pathname==='/'||url.pathname==='/index.html'||url.pathname.startsWith('/auth/')))return redirect(res,origin+url.pathname+url.search);
 // Timestamp only a complete command body. Headers, operation metadata and
 // client clocks cannot reserve an earlier cashout. Authentication, rate gates
 // and the transaction still run before any decision is accepted.
 const isCommand=req.method==='POST'&&url.pathname==='/api/command';
 let commandBody,receivedAt;
 if(isCommand){
  if(req.headers['x-bancada-client']!=='web'||!allowsOrigin(req))return json(res,403,{error:'Origem não autorizada.'});
  commandBody=body(req).then(value=>({value,at:Date.now()}),error=>({error}));
 }else{
  state=await store.read();timings.state_read=performance.now()-started;
 }
 if(url.pathname==='/api/cron'){if(req.method!=='GET'||!env.CRON_SECRET||!secureEqual(req.headers.authorization,`Bearer ${env.CRON_SECRET}`))return json(res,401,{error:'Não autorizado.'});const outcome=await syncFeed();return json(res,outcome.ok?200:503,outcome);}
if(req.method==='GET'&&url.pathname==='/healthz'){await store.db.query('SELECT 1');return json(res,200,{ok:true,service:'Betclica'});}const oldToken=req.headers.cookie?.match(/(?:^|; )betclica=([a-f0-9]{64})(?:;|$)/)?.[1];const authStart=performance.now();let session=await auth.session(oldToken);timings.auth=performance.now()-authStart;
 if(demoAllowed&&env.BETCLICA_AUTO_DEMO==='1'&&!session&&url.pathname.startsWith('/api/')){const token=await auth.createSession('u1',true);res.setHeader('Set-Cookie',cookie(token));session=await auth.session(token);}
 if(session&&!isCommand&&!state.users.some(u=>u.id===session.user&&!u.deletedAt)){await auth.logout(oldToken);res.setHeader('Set-Cookie','betclica=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'+(production?'; Secure':''));session=null;}
 if(session&&req.method==='GET'&&needsCasinoExpiry(state))await mutate(s=>expireCasino(s));
 if(req.method==='GET'&&url.pathname==='/auth/google'){
  if(!config().google)throw new Error('Google não configurado.');await auth.rate('google:'+clientIP,20,3600000);const g=await auth.googleStart();res.setHeader('Set-Cookie',`google_state=${g.state}; HttpOnly; SameSite=Lax; Path=/auth; Max-Age=600${production?'; Secure':''}`);
  const dest=new URL('https://accounts.google.com/o/oauth2/v2/auth');dest.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:origin+'/auth/google/callback',response_type:'code',scope:'openid email profile',state:g.state,nonce:g.nonce,code_challenge:g.challenge,code_challenge_method:'S256'});return redirect(res,dest.toString());
 }
 if(req.method==='GET'&&url.pathname==='/auth/google/callback'){
  const c=req.headers.cookie?.match(/(?:^|; )google_state=([a-f0-9]{64})(?:;|$)/)?.[1];const g=await auth.consumeGoogle(url.searchParams.get('state'),c);const code=url.searchParams.get('code');if(!code)throw new Error('Google cancelado.');
  const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:origin+'/auth/google/callback',grant_type:'authorization_code',code_verifier:g.verifier}),signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error('Não foi possível iniciar sessão com Google.');
  const claims=await verifyGoogleToken((await r.json()).id_token,env.GOOGLE_CLIENT_ID,g.nonce);await login(res,oldToken,await accountFor(claims.email.toLowerCase(),claims),false);return redirect(res,'/');
 }
 if(url.pathname.startsWith('/api/')){
  if(req.method==='GET'&&url.pathname==='/api/bootstrap')return json(res,200,{account:session?{...publicUser(state.users.find(u=>u.id===session.user)),demo:!!session.demo}:null,groups:session?myGroups(session):[],config:config()});
  if(req.method==='GET'&&url.pathname==='/api/casino/round'){
   requireSession(session);if(req.headers['x-betclica-live-open']==='1'){if(env.CRASH_REALTIME==='0')return json(res,503,{error:'Canal indisponível.'});await auth.rate('crash-socket:'+session.user,30,60000);}const group=url.searchParams.get('group'),g=state.groups.find(g=>g.id===group),id=url.searchParams.get('id');
   if(!g||!!g.demo!==!!session.demo||!g.members.includes(session.user))throw new Error('Liga não encontrada.');
   const round=[...(state.casinoRounds||[]),...(g.history||[]).flatMap(h=>h.casinoRounds||[])].find(r=>r.id===id&&r.group===group&&r.user===session.user);
   if(!round)return json(res,404,{error:'Ronda não encontrada.'});
   return json(res,200,{round:publicCasinoRound(round),...url.searchParams.get('live')==='1'&&round.status==='running'?{}:{state:getSnapshot(session,group)}});
  }
  if(req.method==='GET'&&url.pathname==='/api/account/export'){requireSession(session);res.setHeader('Content-Disposition','attachment; filename="betclica-dados.json"');return json(res,200,accountData(state,session.user));}
  if(req.method==='GET'&&url.pathname==='/api/state'){requireSession(session);if(url.searchParams.get('passive')!=='1'&&configured&&Date.now()-(state.feed.attempt||0)>=720000){if(defer)defer(syncFeed());else{await syncFeed();state=await store.read();}}const group=url.searchParams.get('group')||myGroups(session)[0]?.id;if(state.events.some(e=>needsResultExpiry(e)))await mutate(s=>expireUnresolved(s));if(state.challenges.some(c=>c.status==='open'&&(state.events.find(e=>e.id===c.event)?.start<=Date.now()||state.groups.find(g=>g.id===c.group)?.end<=Date.now())))await mutate(s=>expireChallenges(s));return json(res,200,getSnapshot(session,group));}
  if(req.method==='GET'&&['/api/messages','/api/ledger','/api/activity','/api/history'].includes(url.pathname)){
   requireSession(session);const group=url.searchParams.get('group');getSnapshot(session,group);
   const before=url.searchParams.get('before')||undefined;
   if(url.pathname==='/api/messages')return json(res,200,messagePage(state,session.user,group,before));
   if(url.pathname==='/api/ledger')return json(res,200,ledgerPage(state,session.user,group,before));
   if(url.pathname==='/api/activity')return json(res,200,activityPage(state,session.user,group,url.searchParams.get('type'),before));
   return json(res,200,{history:seasonHistory(state,session.user,group,Number(url.searchParams.get('season')))});
  }
  if(req.method!=='POST')return json(res,405,{error:'Método não permitido.'});
  if(req.headers['x-bancada-client']!=='web'||!allowsOrigin(req))return json(res,403,{error:'Origem não autorizada.'});
  const rateStart=performance.now();
  await auth.rate('request:'+clientIP,240,60000);
  let c;
  if(isCommand){
   const parsed=await commandBody;
   if(parsed.error)throw parsed.error;
   c=parsed.value;receivedAt=parsed.at;
  }else c=await body(req);
  timings.request_gate=performance.now()-rateStart;
  if(c.type==='casinoCrashCashout')res.crashTiming={started,values:timings,cashout:true};
  if(url.pathname==='/api/auth/email'){if(!config().email)throw new Error('O serviço de email ainda não está configurado.');const request=await auth.requestCode(c.email,clientIP);return json(res,200,{request});}
  if(url.pathname==='/api/auth/verify'){await auth.rate('verify:'+clientIP,30,600000);const email=await auth.verifyCode(c.request,c.code);await login(res,oldToken,await accountFor(email),false);return json(res,200,{ok:true});}
  if(url.pathname==='/api/auth/demo'){if(!demoAllowed)throw new Error('Demonstração desativada.');await login(res,oldToken,'u1',true);return json(res,200,{ok:true});}
  if(url.pathname==='/api/auth/logout'){await auth.logout(oldToken);res.setHeader('Set-Cookie','betclica=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');return json(res,200,{ok:true});}
  requireSession(session);
  if(url.pathname==='/api/account/delete'){if(session.demo)throw new Error('Contas de demonstração não podem ser eliminadas.');const removed=await mutate(s=>removeAccount(s,session.user,c.confirm));await auth.revokeAccount(session.user,removed.email);res.setHeader('Set-Cookie','betclica=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'+(production?'; Secure':''));return json(res,200,{ok:true});}
  if(url.pathname==='/api/account'){const result=await mutate(s=>saveProfile(s,session.user,c));return json(res,200,{result});}
  if(url.pathname==='/api/profile'){if(!demoAllowed||!session.demo||!state.groups.some(g=>g.demo&&g.members.includes(c.user)))throw new Error('Perfis de demonstração indisponíveis.');await login(res,oldToken,c.user,true);return json(res,200,{ok:true});}
  if(url.pathname==='/api/groups/create'){const g=await mutate(s=>createGroup(s,session.user,{...c,demo:!!session.demo}));return json(res,200,{group:g.id});}
  if(url.pathname==='/api/groups/join'){const target=state.groups.find(g=>g.invite===c.invite);if(!target||Boolean(target.demo)!==Boolean(session.demo))throw new Error('Convite inválido para esta conta.');const g=await mutate(s=>joinGroup(s,session.user,c.invite));return json(res,200,{group:g.id});}
  if(url.pathname==='/api/groups/invite'){const g=await mutate(s=>rotateInvite(s,session.user,c.group));return json(res,200,{invite:g.invite,expires:g.inviteExpires});}
  if(url.pathname==='/api/groups/season'){const g=await mutate(s=>startNextSeason(s,session.user,c.group,c));return json(res,200,{group:g.id});}
  if(url.pathname==='/api/command'){
   if(['casinoPrepare','casinoPlay','casinoCrashStart','casinoCrashCashout'].includes(c.type))await auth.rate('casino:'+session.user,120,60000);
   const result=await mutate(s=>{
    accountForId(s,session.user);
    const g=s.groups.find(g=>g.id===c.group);if(!g||!g.members.includes(session.user)||!!g.demo!==!!session.demo)throw new Error('Liga não encontrada.');
    return executeOnce(s,session.user,c,()=>{
    if(!Number.isSafeInteger(c.season)||c.season<1)throw Object.assign(new Error('Atualiza a página antes de confirmar a época.'),{status:400,reason:'season_required',retryable:false});
    if(c.season!==g.season)throw Object.assign(new Error('A época mudou. Atualiza os dados e revê a ação antes de confirmar.'),{status:409,reason:'season_changed',retryable:false});
    if(!g.demo&&c.type==='bet'&&Array.isArray(c.legs))for(const leg of c.legs){
     const market=s.events.find(e=>e.id===leg.event)?.marketInfo?.[leg.outcome];if(!market||['total','spread'].includes(market.kind))continue;
     if(!feedConfig.extendedMarkets)throw new Error('Novas entradas nestes mercados estão desativadas. As apostas aceites continuam a liquidar.');
     if(leg.marketVersion!==1)throw Object.assign(new Error('Atualiza a página para confirmar este tipo de mercado.'),{status:409,reason:'market_version',retryable:false});
    }
    expireChallenges(s);return execute(s,session.user,c,receivedAt);
   });});
   if(c.type==='casinoCrashCashout')onCashoutCommitted?.(result);
   const snapshotStart=performance.now(),next=getSnapshot(session,c.group);timings.snapshot=performance.now()-snapshotStart;return json(res,200,{result,state:next});
  }
  if(url.pathname==='/api/demo/settle'){if(!demoAllowed||!session.demo||!state.events.find(e=>e.id===c.event)?.demo)throw new Error('Simulação indisponível.');await mutate(s=>settle(s,c.event,c.result));return json(res,200,{ok:true});}
  if(url.pathname==='/api/feed/quotes'){
   if(session.demo)throw new Error('Cotações indisponíveis para esta conta.');
   const focus={event:c.event,group:c.group,user:session.user};quoteCompetition(state,focus);
   await auth.rate('quotes:'+session.user,20,60000);
   if(defer&&c.follow===1){
    const requestId=randomUUID();defer(syncFeed({...focus,requestId}).catch(()=>{}));state=await store.read();
    return json(res,200,{ok:true,refresh:{status:'busy',requestId},state:getSnapshot(session,focus.group)});
   }
   const outcome=await syncFeed(focus);state=await store.read();
   return json(res,outcome.ok?200:503,{...outcome,refresh:outcome.refresh||{status:outcome.busy?'busy':'unavailable'},state:getSnapshot(session,focus.group)});
  }
  if(url.pathname==='/api/feed/sync'){if(!state.groups.some(g=>!g.demo&&g.host===session.user))throw new Error('Apenas anfitriões de ligas reais podem atualizar o feed.');if(!configured)throw new Error('Fornecedor não configurado.');const outcome=await syncFeed();state=await store.read();return json(res,outcome.ok?200:503,{feed:state.feed,...outcome});}
  return json(res,404,{error:'Operação não encontrada.'});
 }
 if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'Método não permitido.'});
 if(cloud)return json(res,404,{error:'Rota não encontrada.'});
 const file=resolve(root,'public','.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(resolve(root,'public')+'/'))return json(res,403,{error:'Acesso recusado.'});
 try{const content=readFileSync(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:content);}catch{return json(res,404,{error:'Ficheiro não encontrado.'});}
 }catch(error){if(req.url.startsWith('/auth/'))return redirect(res,'/?login=error');json(res,error.code?503:error.status||400,{error:error.code?'Serviço temporariamente indisponível.':error instanceof SyntaxError?'Pedido inválido.':error.message,...error.reason?{reason:error.reason,retryable:error.retryable}: {}});}
 }
 return {handler,allowsOrigin,syncFeed,maintenance,store,close:()=>store.close()};
}
