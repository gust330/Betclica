import {CASINO_VERSION,casinoMessage,casinoCanonical,resolveCasino,casinoPayout,uniformInteger} from './casino-rules.js';
const encoder=new TextEncoder(),hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
export const newClientSeed=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export async function verifyCasinoRound(round,expectedCommitment=round.commitment,command){
 if(round.version!==CASINO_VERSION||round.status!=='settled'||!/^[a-f0-9]{64}$/.test(round.serverSeed||'')||!/^[a-f0-9]{64}$/.test(round.clientSeed||''))return false;
 if(command&&(round.id!==command.round||round.clientSeed!==command.clientSeed||round.game!==command.game||round.stake!==command.stake||casinoCanonical(round.settings)!==casinoCanonical(command.settings)))return false;
 const commitment=hex(await crypto.subtle.digest('SHA-256',encoder.encode(round.serverSeed)));
 if(commitment!==expectedCommitment||commitment!==round.commitment)return false;
 const key=await crypto.subtle.importKey('raw',encoder.encode(round.serverSeed),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const words=[];const need=new Error('more entropy');
 for(let cursor=0;cursor<128;cursor++){
  const bytes=new DataView(await crypto.subtle.sign('HMAC',key,encoder.encode(casinoMessage(round.id,round.clientSeed,cursor))));
  for(let i=0;i<bytes.byteLength;i+=4)words.push(bytes.getUint32(i));
  let offset=0;try{
   const result=resolveCasino(round.game,round.settings,max=>uniformInteger(()=>{if(offset>=words.length)throw need;return words[offset++];},max));
   return casinoCanonical(result.outcome)===casinoCanonical(round.outcome)&&result.num===round.num&&result.den===round.den&&casinoPayout(round.stake,result)===round.payout;
  }catch(error){if(error!==need)return false;}
 }
 return false;
}
