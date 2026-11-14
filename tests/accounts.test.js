import test from 'node:test';import assert from 'node:assert/strict';
import {createDemo,execute,settle,snapshot,recalculateGroup} from '../src/engine.js';
import {upgradeState,startNextSeason,saveProfile,createGroup,joinGroup} from '../src/leagues.js';
import {accountData,removeAccount,transferHost} from '../src/accounts.js';
import {executeOnce} from '../src/operations.js';import {randomUUID} from 'node:crypto';
const build=()=>{const s=upgradeState(createDemo());s.users[1].email='own@example.test';s.users[1].googleSub='private-provider-id';s.users[2].email='peer@example.test';return s;};
test('account export includes own complete history and excludes peer identities and private pool picks',()=>{
 const s=build(),bet=execute(s,'u2',{type:'bet',group:'g1',stake:1000,legs:[{event:'e1',outcome:'home'}]});
 const p=execute(s,'u1',{type:'pool',group:'g1',title:'Private picks',format:'matchday',events:['e1'],entry:1000});execute(s,'u1',{type:'enter',group:'g1',id:p.id,picks:[{event:'e1',outcome:'away'}]});execute(s,'u2',{type:'enter',group:'g1',id:p.id,picks:[{event:'e1',outcome:'home'}]});
 s.groups[0].history.push({season:0,bets:[{...bet,id:'archived-own'},{...bet,id:'archived-peer',user:'u1'}],challenges:[],pools:[],ledger:[],votes:[],ranking:[]});
 const vote=execute(s,'u1',{type:'promotion',group:'g1',promotion:{percent:10,cap:1000,hours:1}});s.audit.push({id:'own-audit',user:'u2',kind:'join',at:Date.now()});s.boosts.push('g1:u2','g1:u3');
 const result=accountData(s,'u2'),json=JSON.stringify(result);assert.equal(result.account.email,'own@example.test');assert(json.includes('archived-own'));assert(!json.includes('archived-peer'));assert(!json.includes('peer@example.test'));assert(!json.includes(s.groups[0].invite));
 assert.deepEqual(result.groups[0].pools.find(row=>row.id===p.id).entries.map(row=>row.user),['u2']);assert.equal(result.groups.length,1);assert(!json.includes('operations'));assert(!json.includes('feed'));
 assert.equal(result.groups[0].votes.find(row=>row.id===vote.id)?.eligible,true);assert(result.audit.some(row=>row.id==='own-audit'));assert.deepEqual(result.boosts,['g1:u2']);
 result.account.name='mutated export';assert.notEqual(s.users[1].name,result.account.name);assert.throws(()=>accountData(s,'missing'));
});
test('host handover requires an active same-league member and rotates the invite without touching money',()=>{
 const s=build(),before=JSON.stringify(s.wallets),invite=s.groups[0].invite;
 assert.throws(()=>transferHost(s,'u2','g1','u3'));assert.throws(()=>transferHost(s,'u1','g2','u2'));assert.throws(()=>transferHost(s,'u1','g1','u1'));
 s.users[2].deletedAt=Date.now();assert.throws(()=>transferHost(s,'u1','g1','u3'));delete s.users[2].deletedAt;
 const c={type:'transferHost',group:'g1',target:'u2',operation:{id:randomUUID(),createdAt:Date.now()}};const first=executeOnce(s,'u1',c,()=>execute(s,'u1',c));const replay=executeOnce(s,'u1',c,()=>execute(s,'u1',c));assert.deepEqual(first,replay);
 assert.equal(s.groups[0].host,'u2');assert.notEqual(s.groups[0].invite,invite);assert.equal(JSON.stringify(s.wallets),before);assert(s.audit.some(row=>row.kind==='host-transfer'));
});
test('removal scrubs identity/chat/archive/cache while retaining all accounting and blocking stale mutations',()=>{
 const s=build();const b=execute(s,'u2',{type:'bet',group:'g1',stake:1000,legs:[{event:'e1',outcome:'home'}]});const m=execute(s,'u2',{type:'message',group:'g1',text:'private authored text',receipt:b.id});execute(s,'u2',{type:'react',group:'g1',id:s.messages[1].id,emoji:'💚'});
 const c={type:'react',group:'g1',id:m.id,emoji:'🔥',operation:{id:randomUUID(),createdAt:Date.now()}};executeOnce(s,'u1',c,()=>execute(s,'u1',c));s.groups[0].history.push({season:0,ranking:[{id:'u2',name:'Inês',initials:'IN',color:'coral',profit:100}]});
 const peerReaction={type:'react',group:'g1',id:s.messages[1].id,emoji:'🔥',operation:{id:randomUUID(),createdAt:Date.now()}};executeOnce(s,'u3',peerReaction,()=>execute(s,'u3',peerReaction));
 const wallets=structuredClone(s.wallets),bets=structuredClone(s.bets);assert.throws(()=>removeAccount(s,'u2','wrong'));assert.equal(s.users[1].email,'own@example.test');
 removeAccount(s,'u2','ELIMINAR');assert.equal(s.users[1].name,'Conta eliminada');assert.equal(s.users[1].email,undefined);assert.equal(s.users[1].googleSub,undefined);assert.equal(s.groups[0].history[0].ranking[0].name,'Conta eliminada');
 assert(!JSON.stringify(s).includes('private authored text'));assert(!JSON.stringify(s.messages).includes('💚":["u2"]'));assert.deepEqual(s.wallets,wallets);assert.deepEqual(s.bets,bets);assert(s.groups[0].members.includes('u2'));
 assert(!s.operations.find(row=>row.user==='u3').result.reactions['💚'].includes('u2'),'Cached peer reactions cannot restore a removed reaction');
 assert(!snapshot(s,'u1','g1').ranking.some(u=>u.id==='u2'));assert.throws(()=>snapshot(s,'u2','g1'));assert.throws(()=>execute(s,'u2',{type:'message',group:'g1',text:'stale session'}));assert.throws(()=>saveProfile(s,'u2',{name:'resurrect',color:'lime'}));assert.throws(()=>createGroup(s,'u2',{}));assert.throws(()=>joinGroup(s,'u2',s.groups[0].invite));assert.throws(()=>accountData(s,'u2'));
 const rules={name:'Next season',days:30,bankroll:100000,rescueAmount:0,rescueCount:0,rescueThreshold:0};const end=s.groups[0].end;s.groups[0].end=Date.now()-1;assert.throws(()=>startNextSeason(s,'u1','g1',rules),/liquidar/);s.groups[0].end=end;
 settle(s,'e1','home');const cash=structuredClone(s.wallets);recalculateGroup(s,'g1');assert.deepEqual(s.wallets,cash,'Correction replay must reset even retained anonymous wallets');assert.equal(s.bets.find(row=>row.id===b.id).payout,2350);
 const v=execute(s,'u1',{type:'promotion',group:'g1',promotion:{percent:10,cap:1000,hours:1}});assert(!v.eligible.includes('u2'));
 s.groups[0].end=Date.now()-1;startNextSeason(s,'u1','g1',{name:'Next season',days:30,bankroll:100000,rescueAmount:0,rescueCount:0,rescueThreshold:0});assert(!s.groups[0].members.includes('u2'));assert.equal(s.wallets.g1.u2,undefined);assert(s.groups[0].history.at(-1).bets.some(row=>row.id===b.id));
 assert(snapshot(s,'u1','g1').users.find(row=>row.id==='u2')?.deleted,'Retired chat authors still need a neutral identity for cached reply context');
});
test('a host must hand over shared leagues; deleting a solo host closes its invite',()=>{
 const s=build();assert.throws(()=>removeAccount(s,'u1','ELIMINAR'),/anfitrião/i);assert.equal(s.users[0].deletedAt,undefined);transferHost(s,'u1','g1','u3');transferHost(s,'u1','g2','u3');removeAccount(s,'u1','ELIMINAR');
 const solo=build();solo.groups[0].members=['u1'];solo.groups[1].members=['u1'];removeAccount(solo,'u1','ELIMINAR');assert(solo.groups.every(g=>g.closed&&g.inviteExpires===0));
});
