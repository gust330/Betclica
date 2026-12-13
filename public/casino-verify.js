import {SOLARIS_VERSION,resolveSolaris} from './solaris.js';
import {CASINO_VERSION,casinoMessage,casinoCanonical,resolveCasino,casinoPayout,uniformInteger} from './casino-rules.js';
import {CRASH_VERSIONS,CRASH_START_DELAY,drawCrash,crashSettings,crashResolution} from './crash-rules.js';
const encoder=new TextEncoder(),hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
export const newClientSeed=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export async function verifyCasinoRound(round,expectedCommitment=round.commitment,command){
 if(![CASINO_VERSION,SOLARIS_VERSION,...CRASH_VERSIONS].includes(round.version)||round.status!=='settled'||!/^[a-f0-9]{64}$/.test(round.serverSeed||'')||!/^[a-f0-9]{64}$/.test(round.clientSeed||''))return false;
 if(command&&(round.id!==command.round||round.clientSeed!==command.clientSeed||round.game!==command.game||round.stake!==command.stake||casinoCanonical(round.settings)!==casinoCanonical(command.settings)))return false;
 if(command?.type==='casinoCrashStart'&&round.version!==(command.rulesVersion??2))return false;
 if(command?.type==='casinoPlay'&&round.version!==(command.rulesVersion??CASINO_VERSION))return false;
 if(round.version===SOLARIS_VERSION&&(round.game!=='slots'||casinoCanonical(round.settings)!=='{}'))return false;
 const commitment=hex(await crypto.subtle.digest('SHA-256',encoder.encode(round.serverSeed)));
 if(commitment!==expectedCommitment||commitment!==round.commitment)return false;
 const key=await crypto.subtle.importKey('raw',encoder.encode(round.serverSeed),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const words=[];const need=new Error('more entropy');
 for(let cursor=0;cursor<4096;cursor++){
  const bytes=new DataView(await crypto.subtle.sign('HMAC',key,encoder.encode(casinoMessage(round.id,round.clientSeed,cursor,round.version))));
  for(let i=0;i<bytes.byteLength;i+=4)words.push(bytes.getUint32(i));
  // Retry at exponentially growing blocks; long live-Crash proofs stay linear
  // in entropy instead of rerunning a 9900-step draw for every eight words.
  if((cursor+1)&cursor)continue;
  let offset=0;try{
   const integer=max=>uniformInteger(()=>{if(offset>=words.length)throw need;return words[offset++];},max);
   let result;
   if(CRASH_VERSIONS.includes(round.version)){
    if(round.game!=='crash'||!Number.isSafeInteger(round.startedAt)||!Number.isSafeInteger(round.decisionAt)||round.decisionAt<round.startedAt-CRASH_START_DELAY)return false;
    const settings=crashSettings(round.settings),outcome=drawCrash(integer,{revealed:true}),resolution=crashResolution({...round,settings,outcome},round.decisionAt,round.reason==='manual');
    if(!resolution||resolution.cashout!==round.cashout||resolution.reason!==round.reason||resolution.decisionAt!==round.decisionAt||round.finishedAt!==round.decisionAt)return false;
    result={...resolution,outcome};
   }else result=round.version===SOLARIS_VERSION?resolveSolaris(integer):resolveCasino(round.game,round.settings,integer);
   return casinoCanonical(result.outcome)===casinoCanonical(round.outcome)&&result.num===round.num&&result.den===round.den&&casinoPayout(round.stake,result)===round.payout;
  }catch(error){if(error!==need)return false;}
 }
 return false;
}
