import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {CASINO_GAMES,resolveCasino,casinoPayout,uniformInteger,casinoSettings,PLINKO_PAY,SLOT_PAY,CRASH_TARGETS} from '../public/casino-rules.js';
import {verifyCasinoRound} from '../public/casino-verify.js';
import {createDemo,execute,snapshot,recalculateGroup,expireCasino} from '../src/engine.js';
import {upgradeState,startNextSeason,createGroup} from '../src/leagues.js';
import {accountData,removeAccount,transferHost} from '../src/accounts.js';
import {executeOnce} from '../src/operations.js';
import {casinoRandom,publicCasinoRound} from '../src/casino.js';
import {drawCrash,crashTime,crashMultiplier,CRASH_MAX,CRASH_VERSION} from '../public/crash-rules.js';
const fresh=()=>upgradeState(createDemo());
test('a running snapshot never certifies time past its hidden crash or auto-cashout deadline',t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});
 for(const version of [2,3])for(const auto of [0,160]){
  const round={id:'snapshot-test',status:'running',version,startedAt:1900000000000,settings:{auto},outcome:{point:186},serverSeed:'private'},dueAt=crashTime(round.startedAt,auto||186,version);
  t.mock.timers.setTime(dueAt-1);assert.equal(publicCasinoRound(round).serverNow,dueAt-1);
  t.mock.timers.setTime(dueAt+2000);const visible=publicCasinoRound(round);
  assert.equal(visible.serverNow,dueAt-1);assert(crashMultiplier(round.startedAt,visible.serverNow,version)<(auto||186));
  for(const key of ['serverSeed','outcome','payout','decisionAt','finishedAt'])assert(!(key in visible));
  assert.equal(round.status,'running','Serialization must not mutate wallet-owned settlement');
 }
});
const play=(s,game='coin',user='u1',group='g1')=>{const prepared=execute(s,user,{type:'casinoPrepare',group});return execute(s,user,{type:'casinoPlay',group,round:prepared.id,commitment:prepared.commitment,clientSeed:'ab'.repeat(32),stake:100,game,settings:casinoSettings(game)});};
function liveCommand(s,auto=0,min=200,max=10001,version=CRASH_VERSION){
 const prepared=execute(s,'u1',{type:'casinoPrepare',group:'g1'}),round=s.casinoRounds.find(r=>r.id===prepared.id),clientSeed='ab'.repeat(32);
 for(let i=0;i<10000;i++){const seed=i.toString(16).padStart(64,'0'),point=drawCrash(casinoRandom(seed,round.id,clientSeed,version)).point;if(point>=min&&point<=max){round.serverSeed=seed;round.commitment=createHash('sha256').update(seed).digest('hex');return {type:'casinoCrashStart',rulesVersion:version,group:'g1',game:'crash',round:round.id,commitment:round.commitment,clientSeed,stake:1000,settings:{auto}};}}
 throw new Error('Fixture seed not found');
}

test('live Crash has exact 100/n survival at every cashout cent, and integer clock boundaries agree',()=>{
 for(const point of [101,125,173,200,777,10000,10001]){
  let expected=101;const outcome=drawCrash(n=>{assert.equal(n,expected++);return n===point?0:1;});assert.equal(outcome.point,point);assert.equal(expected,10001,'Every draw consumes the complete ladder, without revealing an early failure by work count');
  let steps=0;const replay=drawCrash(n=>{steps++;return n===point?0:1;},{revealed:true});
  assert.deepEqual(replay,outcome);assert.equal(steps,Math.min(point,CRASH_MAX)-100);
 }
 // Product from k=101..n of (k-1)/k telescopes to 100/n.
 let numerator=1n,denominator=1n;const gcd=(a,b)=>b?gcd(b,a%b):a;
 for(let n=101;n<=CRASH_MAX;n++){numerator*=BigInt(n-1);denominator*=BigInt(n);const divisor=gcd(numerator,denominator);numerator/=divisor;denominator/=divisor;assert.equal(numerator*BigInt(n),denominator*100n);const time=crashTime(100000,n);assert(crashMultiplier(100000,time)>=n);assert(crashMultiplier(100000,time-1)<n);}
});

test('live Crash reserves once, conceals its future, pays a manual cashout and independently verifies v3',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});const s=fresh(),c=liveCommand(s),running=execute(s,'u1',c),raw=s.casinoRounds.find(r=>r.id===running.id);
 assert.equal(running.status,'running');for(const key of ['serverSeed','outcome','payout','num','den'])assert(!(key in running));
 assert(!JSON.stringify(accountData(s,'u1')).includes(raw.serverSeed));assert(!JSON.stringify(snapshot(s,'u2','g1')).includes(running.clientSeed));
 const me=snapshot(s,'u1','g1').me;assert.equal(me.cash,99000);assert.equal(me.reserved,1000);assert.equal(me.profit,0);assert.equal(execute(s,'u1',{type:'casinoPrepare',group:'g1'}).id,running.id);
 recalculateGroup(s,'g1');assert.equal(s.wallets.g1.u1.cash,99000);
 t.mock.timers.setTime(crashTime(running.startedAt,173));const result=execute(s,'u1',{type:'casinoCrashCashout',group:'g1',round:running.id,now:0,multiplier:10000});
 assert.equal(result.cashout,173);assert.equal(result.reason,'manual');assert.equal(result.payout,1730);assert.equal(s.wallets.g1.u1.cash,100730);assert.equal(snapshot(s,'u1','g1').me.reserved,0);assert.equal(snapshot(s,'u1','g1').me.byMode.casino,730);
 assert(await verifyCasinoRound(result,c.commitment,c));assert(!await verifyCasinoRound({...result,cashout:174}));assert(!await verifyCasinoRound({...result,decisionAt:result.decisionAt+1000}));
 const ledger=s.ledger.length;assert.deepEqual(execute(s,'u1',{type:'casinoCrashCashout',group:'g1',round:running.id}),result);expireCasino(s);assert.equal(s.ledger.length,ledger);recalculateGroup(s,'g1');assert.equal(s.wallets.g1.u1.cash,100730);
});
test('v3 payout starts at zero, rejects pre-launch cashout and returns only half the stake at 0.50x',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});const s=fresh(),c=liveCommand(s),running=execute(s,'u1',c);
 assert.equal(running.version,3);assert.equal(crashMultiplier(running.startedAt,running.startedAt),0);assert.throws(()=>execute(s,'u1',{type:'casinoCrashCashout',group:'g1',round:running.id}),/arrancou/);assert.equal(s.wallets.g1.u1.cash,99000);
 t.mock.timers.setTime(crashTime(running.startedAt,50));const half=execute(s,'u1',{type:'casinoCrashCashout',group:'g1',round:running.id});assert.equal(half.cashout,50);assert.equal(half.payout,500);assert.equal(s.wallets.g1.u1.cash,99500);assert.equal(snapshot(s,'u1','g1').me.byMode.casino,-500);assert(await verifyCasinoRound(half,c.commitment,c));assert(!await verifyCasinoRound(half,c.commitment,{...c,rulesVersion:2}));
 const zeroState=fresh(),zeroCommand=liveCommand(zeroState),zeroRound=execute(zeroState,'u1',zeroCommand);t.mock.timers.setTime(zeroRound.startedAt);const zero=execute(zeroState,'u1',{type:'casinoCrashCashout',group:'g1',round:zeroRound.id});assert.equal(zero.cashout,0);assert.equal(zero.payout,0);assert.equal(zeroState.wallets.g1.u1.cash,99000);assert(await verifyCasinoRound(zero,zeroCommand.commitment,zeroCommand));
});
test('old tabs and v2 receipts retain their 1x clock and pre-launch refund',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});const s=fresh(),c=liveCommand(s,0,200,10001,2);delete c.rulesVersion;const running=execute(s,'u1',c);assert.equal(running.version,2);assert.equal(crashMultiplier(running.startedAt,running.startedAt,2),100);
 const receipt=execute(s,'u1',{type:'casinoCrashCashout',group:'g1',round:running.id});assert.equal(receipt.payout,1000);assert(await verifyCasinoRound(receipt,c.commitment,c));
 const automaticState=fresh(),oldCommand=liveCommand(automaticState,125,200,10001,2);delete oldCommand.rulesVersion;const oldRound=execute(automaticState,'u1',oldCommand);t.mock.timers.setTime(crashTime(oldRound.startedAt,125,2));expireCasino(automaticState);const automatic=snapshot(automaticState,'u1','g1').casino.rounds[0];assert.equal(automatic.cashout,125);assert.equal(automatic.payout,1250);assert(await verifyCasinoRound(automatic,oldCommand.commitment,oldCommand));
});

test('Crash at the exact boundary beats a late forged cashout; repeat settlement never pays twice',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});const s=fresh(),c=liveCommand(s,0,125,125),running=execute(s,'u1',c);
 t.mock.timers.setTime(crashTime(running.startedAt,125));const lost=execute(s,'u1',{type:'casinoCrashCashout',group:'g1',round:running.id,decisionAt:running.startedAt,multiplier:10000});
 assert.equal(lost.reason,'crash');assert.equal(lost.payout,0);assert(await verifyCasinoRound(lost,c.commitment,c));assert.equal(s.wallets.g1.u1.cash,99000);expireCasino(s);assert.equal(s.wallets.g1.u1.cash,99000);
});

test('automatic Crash cashout and the mandatory cap settle without an online client and retain proof/season accounting',async t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});
 for(const auto of [125,0]){const s=fresh(),c=liveCommand(s,auto,auto?200:10001),running=execute(s,'u1',c),target=auto||10000;
  t.mock.timers.setTime(crashTime(running.startedAt,target)+1000);expireCasino(s);const result=snapshot(s,'u1','g1').casino.rounds[0];assert.equal(result.reason,'auto');assert.equal(result.cashout,target);assert.equal(result.finishedAt,crashTime(running.startedAt,target));assert(await verifyCasinoRound(result,c.commitment,c));
  const cash=s.wallets.g1.u1.cash;expireCasino(s);assert.equal(s.wallets.g1.u1.cash,cash);s.groups[0].end=Date.now()-1;startNextSeason(s,'u1','g1',{name:'Next',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});assert.equal(s.groups[0].history[0].casinoRounds[0].status,'settled');assert.equal(s.wallets.g1.u1.cash,100000);
 }
});
test('removing an account cannot let rollover archive an unresolved live stake',t=>{
 t.mock.timers.enable({apis:['Date'],now:1900000000000});const s=fresh(),c=liveCommand(s,0,500),running=execute(s,'u1',c);
 transferHost(s,'u1','g1','u2');transferHost(s,'u1','g2','u3');removeAccount(s,'u1','ELIMINAR');s.groups[0].end=Date.now()-1;
 const rules={name:'Next',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0};assert.throws(()=>startNextSeason(s,'u2','g1',rules),/liquidar/);assert.equal(s.groups[0].season,1);
 t.mock.timers.setTime(crashTime(running.startedAt,10001)+1);startNextSeason(s,'u2','g1',rules);assert.equal(s.groups[0].season,2);assert.equal(s.groups[0].history[0].casinoRounds.find(r=>r.id===running.id).status,'settled');
});

test('all nine public game tables have exactly zero house edge before cent rounding',()=>{
 assert.equal(CASINO_GAMES.length,9);
 let slots=0;for(let a=0;a<5;a++)for(let b=0;b<5;b++)for(let c=0;c<5;c++){const values=[a,b,c];const r=resolveCasino('slots',{},()=>values.shift());slots+=r.num/r.den;}assert.equal(slots,125);
 let plinko=0;for(let bits=0;bits<256;bits++){let i=0;const r=resolveCasino('plinko',{},()=>bits>>i++&1);plinko+=r.num;}assert.equal(plinko,25600);
 for(const bet of ['red','black','even','odd','number']){let total=0;for(let number=0;number<37;number++){const r=resolveCasino('roulette',bet==='number'?{bet,number:7}:{bet},()=>number);total+=r.num/r.den;}assert(Math.abs(total-37)<1e-10);}
 let wheel=0;for(let n=0;n<12;n++)wheel+=resolveCasino('wheel',{},()=>n).num;assert.equal(wheel,12);
 for(const threshold of [10,25,50,75,90]){let total=0;for(let n=0;n<10000;n++)total+=resolveCasino('dice',{threshold},()=>n).num;assert.equal(total,10000*threshold);}
 for(const target of CRASH_TARGETS)assert.equal(Math.floor(100000000/target)*target,100000000);
 for(const bet of ['low','high','triple']){let total=0;for(let a=0;a<6;a++)for(let b=0;b<6;b++)for(let c=0;c<6;c++){const v=[a,b,c];total+=resolveCasino('sicbo',{bet},()=>v.shift()).num;}assert.equal(total,216);}
 // Keno: C(20,5)=15504; exactly two matches: 3*C(17,3)=2040;
 // exactly three: C(17,2)=136. All unordered draws are equiprobable.
 assert.equal(2040*4+136*54,15504);assert.equal(resolveCasino('coin',{side:'heads'},()=>0).num+resolveCasino('coin',{side:'heads'},()=>1).num,2);
 assert.equal(casinoPayout(101,{num:37,den:18}),207);assert.deepEqual(PLINKO_PAY,[810,300,150,75,34,75,150,300,810]);assert.equal(SLOT_PAY[4],40);
});

test('unbiased integer rejection and settings reject invalid or hidden controls',()=>{
 const words=[4294967295,4294967290,8];assert.equal(uniformInteger(()=>words.shift(),10),8);assert.equal(words.length,0);
 for(const p of [{target:1},{target:10001},{target:200,rig:true}])assert.throws(()=>casinoSettings('crash',p));
 assert.throws(()=>casinoSettings('keno',{picks:[1,1,2]}));assert.throws(()=>casinoSettings('keno',{picks:[0,1,2]}));assert.throws(()=>casinoSettings('roulette',{bet:'red',number:7}));assert.throws(()=>casinoSettings('slots',{chance:1}));assert.throws(()=>casinoPayout(0,{num:2,den:1}));
});

test('HMAC stream matches an independent Python hashlib/hmac test vector across cursor blocks',()=>{
 const rng=casinoRandom('00'.repeat(32),'00000000-0000-4000-8000-000000000000','11'.repeat(32));
 assert.deepEqual(Array.from({length:12},()=>rng(1000000)),[501903,609138,281622,707851,322716,761267,840640,842469,388605,934186,117385,492999]);
});

test('commitment is fixed before fresh client entropy and all nine games independently verify',async()=>{
 const s=fresh();for(const g of CASINO_GAMES){
  const prepared=execute(s,'u1',{type:'casinoPrepare',group:'g1'});assert(!('serverSeed'in prepared));assert.equal(execute(s,'u1',{type:'casinoPrepare',group:'g1'}).id,prepared.id);
  const record=play(s,g.id);assert.equal(record.commitment,prepared.commitment);assert.equal(createHash('sha256').update(record.serverSeed).digest('hex'),prepared.commitment);assert(await verifyCasinoRound(record,prepared.commitment));
  assert(!await verifyCasinoRound({...record,payout:record.payout+1}));assert(!await verifyCasinoRound({...record,clientSeed:'invalid'}));assert(!await verifyCasinoRound({...record,serverSeed:'00'.repeat(32)}));
  assert(!await verifyCasinoRound(record,prepared.commitment,{round:record.id,clientSeed:'cd'.repeat(32),game:record.game,stake:record.stake,settings:record.settings}));
  assert(snapshot(s,'u1','g1').casino.active.id!==record.id);
 }
});

test('casino settles in the existing wallet/rank and replays exactly once',()=>{
 const s=fresh(),round=execute(s,'u1',{type:'casinoPrepare',group:'g1'}),command={type:'casinoPlay',group:'g1',game:'coin',round:round.id,commitment:round.commitment,clientSeed:'00'.repeat(32),stake:250,settings:{side:'heads'},operation:{id:randomUUID(),createdAt:Date.now()}};
 const accepted=executeOnce(s,'u1',command,()=>execute(s,'u1',command)),cash=100000-250+accepted.payout,ledger=s.ledger.length;
 assert.equal(s.wallets.g1.u1.cash,cash);assert.equal(s.wallets.g2.u1.cash,100000);assert.deepEqual(executeOnce(s,'u1',command,()=>{throw new Error('must not execute');}),accepted);assert.equal(s.ledger.length,ledger);
 const me=snapshot(s,'u1','g1').me;assert.equal(me.profit,accepted.payout-250);assert.equal(me.byMode.casino,me.profit);assert.equal(me.reserved,0);
 assert.throws(()=>execute(s,'u1',{...command,operation:undefined}));assert.equal(s.wallets.g1.u1.cash,cash);
 const before=structuredClone(s.wallets);recalculateGroup(s,'g1');assert.deepEqual(s.wallets,before,'Sports corrections must preserve immutable casino results');
});

test('forged commitments, outsiders, old seasons, bad stakes and expired rounds never debit',()=>{
 const s=fresh(),round=execute(s,'u1',{type:'casinoPrepare',group:'g1'}),base={type:'casinoPlay',group:'g1',game:'coin',round:round.id,commitment:round.commitment,clientSeed:'ab'.repeat(32),stake:100,settings:{side:'heads'}};
 for(const change of [{commitment:'00'.repeat(32)},{clientSeed:'x'},{stake:100001},{stake:-1},{settings:{rig:1}},{group:'g2'}]){assert.throws(()=>execute(s,'u1',{...base,...change}));assert.equal(s.wallets.g1.u1.cash,100000);}
 assert.throws(()=>execute(s,'u2',base));s.casinoRounds[0].expiresAt=Date.now()-1;assert.throws(()=>execute(s,'u1',base));assert.equal(s.wallets.g1.u1.cash,100000);
 s.groups[0].end=Date.now()-1;assert.throws(()=>execute(s,'u1',{type:'casinoPrepare',group:'g1'}));
});

test('public snapshots, exports and season archives never expose future server seeds or another player history',()=>{
 const s=fresh(),a=play(s),b=play(s,'slots','u2'),raw=s.casinoRounds.find(r=>r.status==='prepared'&&r.user==='u1').serverSeed;
 const snap=snapshot(s,'u1','g1');assert.equal(snap.casino.rounds.length,1);assert.equal(snap.casino.rounds[0].id,a.id);assert(!JSON.stringify(snap).includes(raw));assert(!snap.casino.rounds.some(r=>r.id===b.id));
 assert(!JSON.stringify(accountData(s,'u1')).includes(raw));
 s.groups[0].end=Date.now()-1;startNextSeason(s,'u1','g1',{name:'Next',bankroll:100000,days:30,rescueAmount:0,rescueCount:0,rescueThreshold:0});
 assert.equal(s.groups[0].history[0].casinoRounds.filter(r=>r.status==='settled').length,2);assert.equal(s.wallets.g1.u1.cash,100000);assert.equal(snapshot(s,'u1','g1').me.byMode.casino,0);assert.equal(s.casinoRounds.filter(r=>r.group==='g1').length,0);
 assert.equal(accountData(s,'u1').groups[0].history[0].casinoRounds.filter(r=>r.status==='settled').length,1);
 removeAccount(s,'u2','ELIMINAR');assert.equal(s.users.find(u=>u.id==='u2').name,'Conta eliminada');assert(s.groups[0].history[0].casinoRounds.some(r=>r.id===b.id));
});
