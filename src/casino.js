import {SOLARIS_VERSION,resolveSolaris} from '../public/solaris.js';
import {randomBytes,randomUUID,createHash,createHmac} from 'node:crypto';
import {CASINO_VERSION,casinoSettings,resolveCasino,casinoPayout,uniformInteger,casinoMessage} from '../public/casino-rules.js';
import {CRASH_VERSIONS,CRASH_START_DELAY,crashSettings,drawCrash,crashResolution} from '../public/crash-rules.js';
const check=(ok,message)=>{if(!ok)throw new Error(message);};
export function publicCasinoRound(round){
 if(round.status==='running'){
  const now=Date.now(),due=crashResolution(round,now);
  // A read may have crossed the deadline while authenticating or building its
  // response. Never certify an already-ended instant as running, or leak its
  // future deadline/point. The next settlement read still owns wallet changes.
  const serverNow=due?Math.min(now,due.decisionAt-1):now;
  return Object.fromEntries(['id','version','user','group','season','commitment','status','at','game','settings','clientSeed','stake','startedAt'].map(key=>[key,round[key]]).concat([['serverNow',serverNow]]));
 }
 const {serverSeed,...visible}=round,status=round.status==='prepared'&&round.expiresAt<=Date.now()?'expired':round.status;
 return {...visible,status,...status!=='prepared'?{serverSeed}:{}};
}
export function prepareCasino(s,user,group){
 const rounds=s.casinoRounds??=[],now=Date.now();
 const running=rounds.find(r=>r.user===user&&r.group===group.id&&r.status==='running');
 if(running)return publicCasinoRound(running);
 const existing=rounds.find(r=>r.user===user&&r.group===group.id&&r.season===group.season&&r.status==='prepared'&&r.expiresAt>now);
 if(existing)return publicCasinoRound(existing);
 for(const r of rounds.filter(r=>r.user===user&&r.group===group.id&&r.status==='prepared'))r.status='expired';
 const serverSeed=randomBytes(32).toString('hex'),round={id:randomUUID(),version:CASINO_VERSION,user,group:group.id,season:group.season,serverSeed,commitment:createHash('sha256').update(serverSeed).digest('hex'),status:'prepared',at:now,expiresAt:now+600000};
 rounds.push(round);return publicCasinoRound(round);
}
export function casinoRandom(serverSeed,id,clientSeed,version=1){
 let cursor=0,buffer=Buffer.alloc(0),offset=0;
 return max=>uniformInteger(()=>{if(offset>=buffer.length){buffer=createHmac('sha256',serverSeed).update(casinoMessage(id,clientSeed,cursor++,version)).digest();offset=0;}const word=buffer.readUInt32BE(offset);offset+=4;return word;},max);
}
export function resolveCasinoRound(s,user,group,c){
 check(typeof c.clientSeed==='string'&&/^[0-9a-f]{64}$/.test(c.clientSeed),'A semente do dispositivo é inválida.');
 const round=(s.casinoRounds||[]).find(r=>r.id===c.round&&r.user===user&&r.group===group.id&&r.season===group.season);
 check(round?.status==='prepared'&&round.expiresAt>Date.now()&&c.commitment===round.commitment,'Esta ronda já foi utilizada ou expirou. Prepara outra ronda.');
 const version=c.rulesVersion??CASINO_VERSION;
 const solar=c.game==='slots'&&version===SOLARIS_VERSION;
 check(version===CASINO_VERSION||solar,'Versão de jogo indisponível. Atualiza a página.');
 const settings=casinoSettings(c.game,c.settings);
 const integer=casinoRandom(round.serverSeed,round.id,c.clientSeed,version);
 const resolved=solar?resolveSolaris(integer):resolveCasino(c.game,settings,integer);
 const payout=casinoPayout(c.stake,resolved);
 return {round,record:{...round,version,status:'settled',game:c.game,settings,clientSeed:c.clientSeed,stake:c.stake,payout,...resolved,finishedAt:Date.now()}};
}
export function casinoSnapshot(s,user,group){
 const rounds=(s.casinoRounds||[]).filter(r=>r.user===user&&r.group===group.id&&r.season===group.season);
 return {active:rounds.filter(r=>r.status==='prepared'&&r.expiresAt>Date.now()).map(publicCasinoRound)[0]||null,running:rounds.filter(r=>r.status==='running').map(publicCasinoRound)[0]||null,rounds:rounds.filter(r=>r.status==='settled').slice(-50).reverse().map(publicCasinoRound)};
}
export function startCasinoCrash(s,user,group,c){
 check(c.game==='crash','Jogo Crash inválido.');
 // Old tabs do not send a version and keep the v2 clock/payout contract.
 const version=c.rulesVersion??2;check(CRASH_VERSIONS.includes(version),'Atualiza a página para jogar esta versão do Crash.');
 check(typeof c.clientSeed==='string'&&/^[0-9a-f]{64}$/.test(c.clientSeed),'A semente do dispositivo é inválida.');
 const round=(s.casinoRounds||[]).find(r=>r.id===c.round&&r.user===user&&r.group===group.id&&r.season===group.season);
 check(round?.status==='prepared'&&round.expiresAt>Date.now()&&round.commitment===c.commitment,'Esta ronda já foi utilizada ou expirou.');
 check(!(s.casinoRounds||[]).some(r=>r.user===user&&r.group===group.id&&r.status==='running'),'Já tens uma ronda Crash em curso.');
 const settings=crashSettings(c.settings),outcome=drawCrash(casinoRandom(round.serverSeed,round.id,c.clientSeed,version));
 return {round,record:{...round,version,status:'running',game:'crash',settings,clientSeed:c.clientSeed,stake:c.stake,startedAt:Date.now()+CRASH_START_DELAY,outcome}};
}
export const casinoCrashDue=(round,now=Date.now())=>round.status==='running'&&!!crashResolution(round,now);
export function resolveCasinoCrash(round,now=Date.now(),manual=false){
 const resolution=crashResolution(round,now,manual);if(!resolution)return null;
 return {...round,...resolution,status:'settled',payout:casinoPayout(round.stake,resolution),finishedAt:resolution.decisionAt};
}
