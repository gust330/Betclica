import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync} from 'node:child_process';
import {casinoArt,casinoHistory} from '../public/casino-ui.js';import {createDemo,execute} from '../src/engine.js';import {upgradeState} from '../src/leagues.js';
test('roulette and wheel visibly bind their selected sector and orientation to the result',()=>{
 for(const [number,index]of [[0,0],[1,23],[17,8],[36,13]]){const html=casinoArt('roulette',{outcome:{number}});assert(html.includes(`data-outcome="${number}"`));assert.equal(Number(html.match(/data-rotation="([^"]+)"/)[1]),-(index+.5)*360/37);assert(html.includes('#9c393b')&&html.includes('#181d16')&&html.includes('#2d694d'));}
 for(const sector of [0,3,11]){const html=casinoArt('wheel',{outcome:{sector}});assert(html.includes(`data-outcome="${sector}"`));assert.equal(Number(html.match(/data-rotation="([^"]+)"/)[1]),-(sector+.5)*30);}
});
test('unused expired commitments are not rendered as money receipts',()=>{
 const html=casinoHistory([{status:'expired',id:'unused',serverSeed:'unused'}]);assert(!html.includes('NaN'));assert(!html.includes('Invalid Date'));assert(!html.includes('casino-receipt'));
});
test('downloaded proof format verifies with the standalone CLI and rejects a changed payout',()=>{
 const s=upgradeState(createDemo()),prepared=execute(s,'u1',{type:'casinoPrepare',group:'g1'}),record=execute(s,'u1',{type:'casinoPlay',group:'g1',game:'coin',settings:{side:'heads'},stake:100,round:prepared.id,commitment:prepared.commitment,clientSeed:'ab'.repeat(32)}),dir=mkdtempSync(join(tmpdir(),'casino-proof-')),path=join(dir,'round.json');
 try{writeFileSync(path,JSON.stringify(record));assert(execFileSync(process.execPath,['scripts/verify-casino.mjs',path],{encoding:'utf8'}).includes('VERIFIED'));writeFileSync(path,JSON.stringify({...record,payout:record.payout+1}));assert.throws(()=>execFileSync(process.execPath,['scripts/verify-casino.mjs',path],{stdio:'pipe'}),error=>error.status===1);}finally{rmSync(dir,{recursive:true,force:true});}
});
