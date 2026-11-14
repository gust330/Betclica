import {randomBytes,randomInt,createHmac,createHash,timingSafeEqual,createPublicKey,verify} from 'node:crypto';
import {sqliteDatabase,SCHEMA} from './storage.js';
const digest=s=>createHash('sha256').update(s).digest('hex');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export class Auth {
  constructor(db,{secret,send}){this.db=db.query?db:sqliteDatabase(db);this.secret=secret;this.send=send;this.ready=this.db.kind==='postgres'?Promise.resolve():this.db.exec(SCHEMA);}
  mac(s){return createHmac('sha256',this.secret).update(s).digest('hex');}
  async rate(key,max,window){
    await this.ready;const k=this.mac(key),now=Date.now();
    const {rows}=await this.db.query('INSERT INTO auth_limits(key,count,reset) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN auth_limits.reset<=? THEN 1 ELSE auth_limits.count+1 END,reset=CASE WHEN auth_limits.reset<=? THEN excluded.reset ELSE auth_limits.reset END RETURNING count',[k,now+window,now,now]);
    if(Number(rows[0].count)>max)throw new Error('Demasiadas tentativas. Aguarda antes de repetir.');
  }
  async pruneLimits(){await this.ready;const now=Date.now();await this.db.query('DELETE FROM auth_limits WHERE reset<=?',[now]);for(const table of ['sessions','codes','oauth'])await this.db.query(`DELETE FROM ${table} WHERE expires<=?`,[now]);}
  async revokeAccount(user,email){await this.ready;await this.db.query('DELETE FROM sessions WHERE user=?',[user]);if(email)await this.db.query('DELETE FROM codes WHERE email=?',[email]);}
  async requestCode(input,ip){
    await this.ready;const email=String(input||'').trim().toLowerCase();if(email.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email))throw new Error('Introduz um email válido.');
    await this.rate('send-ip:'+ip,20,3600000);await this.rate('send-email:'+email,1,60000);
    const id=randomBytes(24).toString('hex'),code=String(randomInt(1000000)).padStart(6,'0');
    await this.db.query('DELETE FROM codes WHERE email=? OR expires<?',[email,Date.now()]);
    await this.db.query('INSERT INTO codes(id,email,hash,expires,attempts,created) VALUES(?,?,?,?,?,?)',[id,email,this.mac(id+':'+code),Date.now()+600000,0,Date.now()]);
    try{await this.send({email,code});}catch{await this.db.query('DELETE FROM codes WHERE id=?',[id]);throw new Error('Não foi possível enviar o código. Confirma a configuração de email.');}return id;
  }
  async verifyCode(id,code){
    await this.ready;const {rows}=await this.db.query('UPDATE codes SET attempts=attempts+1 WHERE id=? AND expires>? AND attempts<5 RETURNING *',[String(id),Date.now()]);const r=rows[0];
    if(!r||!equal(r.hash,this.mac(id+':'+String(code))))throw new Error('Código inválido ou expirado.');
    const consumed=await this.db.query('DELETE FROM codes WHERE id=? RETURNING email',[id]);if(!consumed.rowCount)throw new Error('Código já utilizado.');return consumed.rows[0].email;
  }
  async createSession(user,demo){await this.ready;const t=randomBytes(32).toString('hex');await this.db.query('DELETE FROM sessions WHERE expires<?',[Date.now()]);await this.db.query('INSERT INTO sessions(token,user,demo,expires) VALUES(?,?,?,?)',[digest(t),user,demo?1:0,Date.now()+(demo?1:30)*86400000]);return t;}
  async session(token){await this.ready;if(!token||!/^[a-f0-9]{64}$/.test(token))return null;return (await this.db.query('SELECT user,demo,expires FROM sessions WHERE token=? AND expires>?',[digest(token),Date.now()])).rows[0]||null;}
  async logout(token){await this.ready;if(token)await this.db.query('DELETE FROM sessions WHERE token=?',[digest(token)]);}
  async googleStart(){await this.ready;const state=randomBytes(32).toString('hex'),nonce=randomBytes(24).toString('hex'),verifier=randomBytes(48).toString('base64url');await this.db.query('DELETE FROM oauth WHERE expires<?',[Date.now()]);await this.db.query('INSERT INTO oauth(state,nonce,verifier,expires) VALUES(?,?,?,?)',[digest(state),nonce,verifier,Date.now()+600000]);return {state,nonce,verifier,challenge:createHash('sha256').update(verifier).digest('base64url')};}
  async consumeGoogle(state,cookie){await this.ready;if(!equal(state,cookie))throw new Error('Sessão Google inválida.');const {rows}=await this.db.query('DELETE FROM oauth WHERE state=? AND expires>? RETURNING *',[digest(state),Date.now()]);if(!rows.length)throw new Error('Sessão Google expirada.');return rows[0];}
}

let keys,keysUntil=0;
export async function verifyGoogleToken(token,clientId,nonce){
  const parts=String(token).split('.');if(parts.length!==3)throw new Error('Token Google inválido.');
  const header=JSON.parse(Buffer.from(parts[0],'base64url')),claims=JSON.parse(Buffer.from(parts[1],'base64url'));
  if(header.alg!=='RS256'||!header.kid)throw new Error('Assinatura Google inválida.');
  if(!keys||keysUntil<Date.now()){const r=await fetch('https://www.googleapis.com/oauth2/v3/certs',{signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error('Não foi possível verificar o Google.');keys=(await r.json()).keys;keysUntil=Date.now()+3600000;}
  const jwk=keys.find(k=>k.kid===header.kid);if(!jwk||!verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),createPublicKey({key:jwk,format:'jwk'}),Buffer.from(parts[2],'base64url')))throw new Error('Assinatura Google inválida.');
  const audiences=Array.isArray(claims.aud)?claims.aud:[claims.aud];
  if(!audiences.includes(clientId)||(claims.azp&&claims.azp!==clientId)||!['accounts.google.com','https://accounts.google.com'].includes(claims.iss)||!Number.isFinite(claims.exp)||claims.exp*1000<=Date.now()||claims.iat*1000>Date.now()+60000||!equal(claims.nonce,nonce)||!claims.sub||claims.email_verified!==true||!claims.email)throw new Error('Identidade Google inválida.');
  return claims;
}
export async function sendLoginEmail({email,code}){
  if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)throw new Error('Email não configurado.');
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[email],subject:'O teu código Betclica',text:`O teu código Betclica é ${code}. Expira em 10 minutos. Se não pediste este código, ignora esta mensagem.`}),signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error('Email não entregue.');
}
