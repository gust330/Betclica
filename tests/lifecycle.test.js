import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemo,execute,snapshot} from '../src/engine.js';
import {createGroup,joinGroup,rotateInvite,startNextSeason,saveProfile,upgradeState} from '../src/leagues.js';
const user=(s,id='real1')=>{s.users.push({id,name:'Amigo',initials:'AM',color:'blue'});return id;};
const config={name:'Liga privada',bankroll:100000,days:30,rescueAmount:20000,rescueCount:2,rescueThreshold:500,demo:false};
test('real group creates isolated wallet and exposes no demo fixtures',()=>{
 const s=upgradeState(createDemo()),u=user(s);const g=createGroup(s,u,config);
 assert.equal(snapshot(s,u,g.id).events.length,0);assert.equal(s.wallets[g.id][u].cash,100000);
 assert.throws(()=>snapshot(s,'u1',g.id));
});
test('invite entry grants equal bankroll once, rotates and expires',()=>{
 const s=upgradeState(createDemo()),a=user(s),b=user(s,'real2');const g=createGroup(s,a,config),token=g.invite;
 joinGroup(s,b,token);joinGroup(s,b,token);assert.equal(s.wallets[g.id][b].cash,100000);
 rotateInvite(s,a,g.id);assert.throws(()=>joinGroup(s,'u1',token));g.inviteExpires=Date.now()-1;assert.throws(()=>joinGroup(s,'u1',g.invite));
});
test('season rollover archives standings and resets boost/grant budget only after cutoff',()=>{
 const s=upgradeState(createDemo()),g=s.groups[0];assert.throws(()=>startNextSeason(s,'u1',g.id,config));
 g.end=Date.now()-1;startNextSeason(s,'u1',g.id,config);assert.equal(g.history.length,1);assert.equal(g.history[0].ranking[0].id,'u2');assert.equal(s.wallets.g1.u1.cash,100000);assert(s.awards.some(a=>a.user==='u2'));
});
test('profile changes cannot edit someone else or claim an unearned title',()=>{
 const s=upgradeState(createDemo());saveProfile(s,'u1',{name:'Gus',color:'mint'});assert.equal(s.users[0].initials,'GU');assert.throws(()=>saveProfile(s,'u1',{name:'Gus',title:'Champion'}));
});
test('rollover refuses outstanding tickets and preserves an archived shared receipt',async()=>{
 const {settle}=await import('../src/engine.js');const s=upgradeState(createDemo());const b=execute(s,'u1',{type:'bet',group:'g1',stake:1000,legs:[{event:'e1',outcome:'home'}]});execute(s,'u1',{type:'message',group:'g1',text:'Boletim',receipt:b.id});s.groups[0].end=Date.now()-1;
 assert.throws(()=>startNextSeason(s,'u1','g1',config));settle(s,'e1','home');startNextSeason(s,'u1','g1',config);assert.equal(snapshot(s,'u1','g1').receipts.find(r=>r.id===b.id).payout,2350);
});
