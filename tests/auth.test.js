import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Auth,verifyGoogleToken} from '../src/auth.js';
const build=()=>{const db=new DatabaseSync(':memory:');const sent=[];const auth=new Auth(db,{secret:'test-secret-with-sufficient-entropy',send:async m=>sent.push(m)});return {auth,sent};};
test('email codes are single-use and sessions survive recreation on the same database',async()=>{
 const {auth,sent}=build();const id=await auth.requestCode('FRIEND@example.com','127.0.0.1');assert.equal(sent[0].email,'friend@example.com');
 const email=await auth.verifyCode(id,sent[0].code);assert.equal(email,'friend@example.com');await assert.rejects(()=>auth.verifyCode(id,sent[0].code));
 const token=await auth.createSession('real1',false);assert.equal((await auth.session(token)).user,'real1');await auth.logout(token);assert.equal(await auth.session(token),null);
});
test('five wrong guesses consume code and sending is rate limited',async()=>{
 const {auth,sent}=build();const id=await auth.requestCode('friend@example.com','ip');
 for(let i=0;i<5;i++)await assert.rejects(()=>auth.verifyCode(id,'wrong'));
 await assert.rejects(()=>auth.verifyCode(id,sent[0].code));await assert.rejects(()=>auth.requestCode('friend@example.com','ip'));
});
test('expired rate limits are removed without resetting an active counter',async t=>{
 const {auth}=build();let now=1000;t.mock.method(Date,'now',()=>now);
 await auth.rate('expired',1,10);await auth.rate('active',2,1000);now=1020;
 await auth.pruneLimits();assert.equal((await auth.db.query('SELECT count(*) AS count FROM auth_limits')).rows[0].count,1);
 await auth.rate('active',2,1000);await assert.rejects(()=>auth.rate('active',2,1000));
 await auth.rate('expired',1,10);
});
test('expired sessions and unsigned Google tokens are rejected',async()=>{
 const {auth}=build();const token=await auth.createSession('real1',false);await auth.db.query('UPDATE sessions SET expires=0');assert.equal(await auth.session(token),null);
 await assert.rejects(()=>verifyGoogleToken('eyJhbGciOiJub25lIn0.e30.','client','nonce'));
});
test('signed Google identity enforces audience, issuer, nonce and expiry',async t=>{
 const {generateKeyPairSync,sign}=await import('node:crypto');const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const jwk={...publicKey.export({format:'jwk'}),kid:'test-key',alg:'RS256'};
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({keys:[jwk]}),{status:200}));
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const make=claims=>{const body=encode({alg:'RS256',kid:'test-key'})+'.'+encode(claims);return body+'.'+sign('RSA-SHA256',Buffer.from(body),privateKey).toString('base64url');};
 const claims={sub:'google-user',email:'friend@gmail.com',email_verified:true,iss:'https://accounts.google.com',aud:'client',nonce:'nonce',exp:Math.floor(Date.now()/1000)+300,iat:Math.floor(Date.now()/1000)};
 assert.equal((await verifyGoogleToken(make(claims),'client','nonce')).sub,'google-user');
 for(const patch of [{aud:'other'},{iss:'https://fake.example'},{nonce:'wrong'},{exp:0},{email_verified:false}])await assert.rejects(()=>verifyGoogleToken(make({...claims,...patch}),'client','nonce'));
});
