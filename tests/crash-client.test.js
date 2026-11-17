import test from 'node:test';import assert from 'node:assert/strict';
import {createCrashChannel} from '../public/crash-channel.js';
function fixture(t){
 let time=0;const sockets=[],rounds=[];t.mock.timers.enable({apis:['setTimeout']});
 class Socket extends EventTarget{constructor(url){super();this.url=url;this.readyState=0;this.bufferedAmount=0;this.sent=[];sockets.push(this);}send(raw){this.sent.push(JSON.parse(raw));}close(){this.readyState=3;this.dispatchEvent(new Event('close'));}open(){this.readyState=1;this.dispatchEvent(new Event('open'));}receive(value){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(value)}));}}
 const channel=createCrashChannel({WebSocketClass:Socket,location:{href:'https://example.test/'},now:()=>time});t.after(()=>channel.stop());
 const watch=(id='one')=>channel.watch({group:'g',id},value=>rounds.push(value));
 const update=(socket,sequence,id='one',serverNow=100)=>socket.receive({type:'round',sequence,status:200,body:{round:{id,status:'running',serverNow}}});
 return {channel,sockets,rounds,watch,update,advance:ms=>{time+=ms;t.mock.timers.tick(ms);}};
}
test('confirmed channel updates are ordered and bound to their watched round',t=>{
 const f=fixture(t);f.watch();const socket=f.sockets[0];socket.open();f.update(socket,2);f.update(socket,1);f.update(socket,3,'wrong');assert.equal(f.rounds.length,1);assert(f.channel.healthy());
 f.watch('two');socket.receive({type:'round',sequence:99,status:200,body:{round:{id:'one',status:'running'}}});assert.equal(f.rounds.length,1);assert(!f.channel.healthy());
 const next=f.sockets[1];next.open();f.update(next,1,'two');assert.equal(f.rounds.length,2);
});
test('cashout requires a healthy matching connection, then resolves only its acknowledgement',async t=>{
 const f=fixture(t);f.watch();const socket=f.sockets[0],command={type:'casinoCrashCashout',round:'one',group:'g'};
 assert.equal(f.channel.request(command),null);socket.open();f.update(socket,1);assert.equal(f.channel.request({...command,round:'other'}),null);
 const pending=f.channel.request(command),sent=socket.sent[0];assert.deepEqual(sent.command,command);
 socket.receive({type:'ack',requestId:'wrong',status:200,body:{result:{id:'wrong'}}});
 socket.receive({type:'ack',requestId:sent.requestId,status:200,body:{result:{id:'one'}}});assert.equal((await pending).body.result.id,'one');
});
test('a dropped or stalled socket releases pending commands for same-operation HTTP recovery',async t=>{
 const f=fixture(t);f.watch();const socket=f.sockets[0];socket.open();f.update(socket,1);
 const pending=f.channel.request({type:'casinoCrashCashout',round:'one',group:'g'});const rejected=assert.rejects(pending,/confirmação/i);socket.close();await rejected;assert(!f.channel.healthy());
 f.advance(300);const next=f.sockets[1];next.open();f.update(next,1);assert(f.channel.healthy());
 f.advance(1600);assert(!f.channel.healthy(),'Unchanged socket must fall back even if it has not closed');
});
test('acknowledgement timeout and scope disposal never carry an old cashout into a new connection',async t=>{
 const f=fixture(t);f.watch();const socket=f.sockets[0];socket.open();f.update(socket,1);
 const pending=f.channel.request({type:'casinoCrashCashout',round:'one',group:'g'}),rejected=assert.rejects(pending,/confirmação/i);f.advance(1200);await rejected;
 f.watch('two');const next=f.sockets.at(-1);next.open();f.update(next,1,'two');assert.equal(next.sent.length,0);
});

test('a settled push disables live health so the UI can fetch a fresh authoritative wallet snapshot',t=>{
 const f=fixture(t);f.watch();const socket=f.sockets[0];socket.open();f.update(socket,1);assert(f.channel.healthy());
 socket.receive({type:'round',sequence:2,status:200,body:{round:{id:'one',status:'settled'}}});assert.equal(f.rounds.length,2);assert(!f.channel.healthy());
});
