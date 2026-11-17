import {randomBytes,randomUUID,createHash,createHmac} from 'node:crypto';
import {CASINO_VERSION,casinoSettings,resolveCasino,casinoPayout,uniformInteger,casinoMessage} from '../public/casino-rules.js';
const check=(ok,message)=>{if(!ok)throw new Error(message);};
export function publicCasinoRound(round){
 const {serverSeed,...visible}=round,status=round.status==='prepared'&&round.expiresAt<=Date.now()?'expired':round.status;
 return {...visible,status,...status!=='prepared'?{serverSeed}:{}};
}
export function prepareCasino(s,user,group){
 const rounds=s.casinoRounds??=[],now=Date.now();
 const existing=rounds.find(r=>r.user===user&&r.group===group.id&&r.season===group.season&&r.status==='prepared'&&r.expiresAt>now);
 if(existing)return publicCasinoRound(existing);
 for(const r of rounds.filter(r=>r.user===user&&r.group===group.id&&r.status==='prepared'))r.status='expired';
 const serverSeed=randomBytes(32).toString('hex'),round={id:randomUUID(),version:CASINO_VERSION,user,group:group.id,season:group.season,serverSeed,commitment:createHash('sha256').update(serverSeed).digest('hex'),status:'prepared',at:now,expiresAt:now+600000};
 rounds.push(round);return publicCasinoRound(round);
}
export function casinoRandom(serverSeed,id,clientSeed){
 let cursor=0,buffer=Buffer.alloc(0),offset=0;
 return max=>uniformInteger(()=>{if(offset>=buffer.length){buffer=createHmac('sha256',serverSeed).update(casinoMessage(id,clientSeed,cursor++)).digest();offset=0;}const word=buffer.readUInt32BE(offset);offset+=4;return word;},max);
}
export function resolveCasinoRound(s,user,group,c){
 check(typeof c.clientSeed==='string'&&/^[0-9a-f]{64}$/.test(c.clientSeed),'A semente do dispositivo é inválida.');
 const round=(s.casinoRounds||[]).find(r=>r.id===c.round&&r.user===user&&r.group===group.id&&r.season===group.season);
 check(round?.status==='prepared'&&round.expiresAt>Date.now()&&c.commitment===round.commitment,'Esta ronda já foi utilizada ou expirou. Prepara outra ronda.');
 const settings=casinoSettings(c.game,c.settings),resolved=resolveCasino(c.game,settings,casinoRandom(round.serverSeed,round.id,c.clientSeed)),payout=casinoPayout(c.stake,resolved);
 return {round,record:{...round,status:'settled',game:c.game,settings,clientSeed:c.clientSeed,stake:c.stake,payout,...resolved,finishedAt:Date.now()}};
}
export function casinoSnapshot(s,user,group){
 const rounds=(s.casinoRounds||[]).filter(r=>r.user===user&&r.group===group.id&&r.season===group.season);
 return {active:rounds.filter(r=>r.status==='prepared'&&r.expiresAt>Date.now()).map(publicCasinoRound)[0]||null,rounds:rounds.filter(r=>r.status==='settled').slice(-50).reverse().map(publicCasinoRound)};
}
