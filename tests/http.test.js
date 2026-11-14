import test from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {DatabaseSync} from 'node:sqlite';import {createHmac,randomBytes,randomUUID} from 'node:crypto';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('real accounts, persisted sessions, invites, membership and demo separation over HTTP',async()=>{
 const temp=mkdtempSync(join(tmpdir(),'betclica-http-')),port=4193,base=`http://127.0.0.1:${port}`,secret='test-only-secret-not-for-production';
 const env={...process.env,KALSHI_TENNIS:'0',DATABASE_URL:'',VERCEL:'',NODE_ENV:'test',PUBLIC_ORIGIN:base,PORT:String(port),BANCADA_DATA_DIR:temp,AUTH_SECRET:secret,ODDS_API_KEY:'',PROPLINE_API_KEY:'',SPORTS_PROVIDER:'odds-api',SPORTS_FEED_URL:'',GOOGLE_CLIENT_ID:'',RESEND_API_KEY:'',BETCLICA_AUTO_DEMO:'0',ALLOW_DEMO:'1'};
 let server;const start=async()=>{server=spawn(process.execPath,['src/server.js'],{env,stdio:'ignore'});for(let i=0;i<100;i++){try{if((await fetch(base+'/api/bootstrap')).ok)return;}catch{}await sleep(50);}throw new Error('Server did not start');};
 const client=()=>({cookie:'',async call(path,body){if(path==='/api/command'&&body)body={season:1,...body,operation:body.operation||{id:randomUUID(),createdAt:Date.now()}};const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Cookie:this.cookie,...body?{'Content-Type':'application/json','Origin':base,'X-Bancada-Client':'web'}:{}},body:body?JSON.stringify(body):undefined});const cookie=r.headers.get('set-cookie');if(cookie)this.cookie=cookie.split(';')[0];return {status:r.status,value:await r.json()};}});
 const signIn=async(c,email)=>{
  // This is a test fixture representing an already-delivered code; no external email is sent.
  const id=randomBytes(24).toString('hex'),code='123456',db=new DatabaseSync(join(temp,'bancada.sqlite'));
  db.prepare('INSERT INTO codes VALUES(?,?,?,?,?,?)').run(id,email,createHmac('sha256',secret).update(id+':'+code).digest('hex'),Date.now()+600000,0,Date.now());db.close();
  const r=await c.call('/api/auth/verify',{request:id,code});assert.equal(r.status,200);
 };
 try{
  await start();const a=client(),b=client(),outsider=client();assert.equal((await a.call('/api/state')).status,401);
  await signIn(a,'host@example.com');await signIn(b,'friend@example.com');const owner=(await a.call('/api/bootstrap')).value.account;assert.equal(owner.demo,false);
  const cfg={name:'Liga de verdade',bankroll:100000,days:30,rescueAmount:20000,rescueCount:2,rescueThreshold:500};
  const created=await a.call('/api/groups/create',cfg);assert.equal(created.status,200);const gid=created.value.group;
  let state=(await a.call('/api/state?group='+gid)).value;assert.equal(state.events.length,0);assert.equal(state.group.demo,false);assert(!state.users.some(u=>u.email));
  const old=state.group.invite;await a.call('/api/groups/invite',{group:gid});assert.equal((await b.call('/api/groups/join',{invite:old})).status,400);
  state=(await a.call('/api/state?group='+gid)).value;assert.equal((await b.call('/api/groups/join',{invite:state.group.invite})).status,200);
  assert.equal((await b.call('/api/state?group='+gid)).value.me.cash,100000);assert.equal((await b.call('/api/profile',{user:'u1'})).status,400);
  const unauthorized=await outsider.call('/api/command',{type:'message',group:gid,text:'intruder'});assert.equal(unauthorized.status,401);
  const message={type:'message',group:gid,text:'Olá liga privada',operation:{id:randomUUID(),createdAt:Date.now()}};
  const sent=await b.call('/api/command',message);assert.equal(sent.status,200);
  assert.equal((await b.call('/api/command',message)).value.result.id,sent.value.result.id);
  assert.equal((await a.call('/api/state?group='+gid)).value.messages.length,1);
  assert.equal((await a.call('/api/command',{type:'bet',group:gid,stake:1000,legs:[{event:'e1',outcome:'home'}]})).status,400);
  await new Promise(r=>{server.once('exit',r);server.kill();});await start();assert.equal((await a.call('/api/bootstrap')).value.account.id,owner.id);
  assert.equal((await a.call('/api/state?group='+gid)).value.messages[0].text,'Olá liga privada');
  await a.call('/api/auth/logout',{});assert.equal((await a.call('/api/state?group='+gid)).status,401);
 }finally{if(server?.exitCode===null)await new Promise(r=>{server.once('exit',r);server.kill();});rmSync(temp,{recursive:true,force:true});}
});
