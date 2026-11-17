import {readFileSync,statSync} from 'node:fs';
import {verifyCasinoRound} from '../public/casino-verify.js';
try{
 const path=process.argv[2];if(!path||process.argv.length!==3||statSync(path).size>1000000)throw new Error('Use: node scripts/verify-casino.mjs round.json');
 const valid=await verifyCasinoRound(JSON.parse(readFileSync(path,'utf8')));
 console.log(valid?'VERIFIED: commitment, random outcome and payout match.':'INVALID: this proof could not be verified.');if(!valid)process.exitCode=1;
}catch(error){console.error(error.message);process.exitCode=1;}
