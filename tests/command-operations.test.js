import {createCrashMetrics} from '../public/crash-metrics.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {prepareCommandOperation,releaseCashoutPreparation,prepareCashoutOperation} from '../public/command-operations.js';
function fixture(){let values={},saves=0;return {pending:()=>structuredClone(values),save:next=>{values=structuredClone(next);saves++;},saves:()=>saves};}
test('adopting a persisted ambiguous command and disposing its view preserves the original recovery ID',()=>{
 const f=fixture(),operation={id:'00000000-0000-4000-8000-000000000001',createdAt:Date.now()};f.save({cashout:operation});
 const ready=prepareCommandOperation('cashout',{type:'casinoCrashCashout',round:'one'},f);assert.deepEqual(ready.body.operation,operation);
 releaseCashoutPreparation({ready,sent:false},f);assert.deepEqual(f.pending().cashout,operation);
 const recovered=prepareCommandOperation('cashout',{type:'casinoCrashCashout',round:'one'},f);assert.equal(recovered.body.operation.id,operation.id);
});
test('new unused prearms are removed, but sent commands and replacement operations survive cleanup',()=>{
 const f=fixture(),ready=prepareCommandOperation('cashout',{type:'casinoCrashCashout',round:'one'},f);
 releaseCashoutPreparation({ready,sent:true},f);assert.equal(f.pending().cashout.id,ready.body.operation.id);
 const replacement={id:'00000000-0000-4000-8000-000000000002',createdAt:Date.now()};f.save({cashout:replacement});releaseCashoutPreparation({ready,sent:false},f);assert.deepEqual(f.pending().cashout,replacement);
 const unused=prepareCommandOperation('unused',{type:'casinoCrashCashout',round:'two'},f);releaseCashoutPreparation({ready:unused,sent:false},f);assert(!f.pending().unused);assert.deepEqual(f.pending().cashout,replacement);
});
test('expired operation metadata requires explicit review and never silently generates a new ID',()=>{
 const f=fixture(),operation={id:'00000000-0000-4000-8000-000000000003',createdAt:Date.now()-86400001};f.save({cashout:operation});
 assert.throws(()=>prepareCommandOperation('cashout',{type:'casinoCrashCashout'},f),error=>error.operationKey==='cashout');assert.deepEqual(f.pending().cashout,operation);
});

test('latency diagnostics retain bounded numeric durations and ignore unrecognized data',()=>{
 const metrics=createCrashMetrics(3);for(const ms of [1,2,3,4])metrics.record('dispatch',ms,'socket');metrics.record('receipt-secret',1);metrics.record('dispatch',NaN);
 let result=metrics.summary();assert.equal(result.samples.length,3);assert.deepEqual(result.summary.dispatch,{count:3,p50:3,p95:4,p99:4});
 metrics.server('storage_wait;dur=12.5, unknown;dur=99','http-fallback');result=metrics.summary();assert.equal(result.summary.storage_wait.p50,12.5);assert.equal(result.samples.length,3);assert(!result.summary.unknown);
});

test('disposed async preparation cannot delete the operation adopted by an active remount',async()=>{
 const f=fixture(),resolves=[];let current;
 const options={...f,key:()=>new Promise(resolve=>resolves.push(resolve)),isCurrent:slot=>slot===current},body={type:'casinoCrashCashout',round:'one'};
 const old=current={sent:false},a=prepareCashoutOperation(old,body,options);releaseCashoutPreparation(old,f);
 const active=current={sent:false},b=prepareCashoutOperation(active,body,options);
 resolves.forEach(resolve=>resolve('cashout'));await Promise.all([a,b]);assert.equal(f.pending().cashout.id,active.ready.body.operation.id);assert.equal(f.saves(),1,'Disposed hashing must never write storage');
});
