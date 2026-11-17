import {randomUUID,X509Certificate} from 'node:crypto';
import {attachDatabasePool} from '@vercel/functions';

const TABLES=/\b(app|sessions|codes|auth_limits|oauth|jobs)\b/g;
export function postgresSQL(sql){let i=0;return sql.replace(TABLES,'betclica_$1').replace(/\buser\b/g,'"user"').replace(/\?/g,()=>'$'+(++i));}
export function postgresConnectionOptions(connectionString,certificate=process.env.DATABASE_SSL_CA){
  if(!certificate)return {connectionString};
  const ca=certificate.replace(/\\n/g,'\n');
  try{new X509Certificate(ca);}catch{throw Object.assign(new Error('DATABASE_SSL_CA must contain a PEM certificate.'),{code:'INVALID_DATABASE_SSL_CA'});}
  const url=new URL(connectionString);
  // pg connection-string SSL parameters otherwise replace the explicit trusted CA.
  for(const key of ['sslmode','sslrootcert','sslcert','sslkey','uselibpqcompat'])url.searchParams.delete(key);
  return {connectionString:url.toString(),ssl:{ca,rejectUnauthorized:true}};
}
export function sqliteDatabase(native){return {
  native,kind:'sqlite',
  async query(sql,params=[]){const statement=native.prepare(sql);if(/^\s*(SELECT|PRAGMA)/i.test(sql)||/\bRETURNING\b/i.test(sql)){const rows=statement.all(...params);return {rows,rowCount:rows.length};}const r=statement.run(...params);return {rows:[],rowCount:Number(r.changes)};},
  async exec(sql){native.exec(sql);},async close(){native.close();}
};}
export const SCHEMA=`
CREATE TABLE IF NOT EXISTS app(id INTEGER PRIMARY KEY CHECK(id=1),body TEXT NOT NULL,revision BIGINT NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user TEXT NOT NULL,demo INTEGER NOT NULL,expires BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS codes(id TEXT PRIMARY KEY,email TEXT NOT NULL,hash TEXT NOT NULL,expires BIGINT NOT NULL,attempts INTEGER NOT NULL,created BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS betclica_codes_email_idx ON codes(email);
CREATE TABLE IF NOT EXISTS auth_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,reset BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS oauth(state TEXT PRIMARY KEY,nonce TEXT NOT NULL,verifier TEXT NOT NULL,expires BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS jobs(name TEXT PRIMARY KEY,token TEXT NOT NULL,expires BIGINT NOT NULL);`;
function parse(row){if(!row)throw new Error('Base de dados não inicializada. Executa npm run db:migrate.');return typeof row.body==='string'?JSON.parse(row.body):row.body;}
function storeFor(db,transaction){return {
  db,kind:db.kind,
  async read(){return parse((await db.query('SELECT body FROM app WHERE id=1')).rows[0]);},
  // shortcut: application state uses one locked row; split by league when concurrent usage requires it.
  async mutate(fn,lease,timings){const started=performance.now();return transaction(async client=>{
    const {rows}=await client.query('SELECT body FROM app WHERE id=1'+(db.kind==='postgres'?' FOR UPDATE':''));
    if(timings)timings.storage_wait=(timings.storage_wait||0)+performance.now()-started;
    if(lease){const owner=await client.query('SELECT token FROM jobs WHERE name=? AND token=? AND expires>?'+(db.kind==='postgres'?' FOR UPDATE':''),[lease.name,lease.token,Date.now()]);if(!owner.rowCount)throw new Error('A tarefa perdeu a concessão.');}
    const state=parse(rows[0]);const result=fn(state);if(result?.then)throw new Error('Uma alteração de estado não pode fazer pedidos externos.');
    await client.query('UPDATE app SET body=?,revision=revision+1 WHERE id=1',[JSON.stringify(state)]);return {state,result};
  });},
  async acquireLease(name,ttl){const token=randomUUID();const r=await db.query('INSERT INTO jobs(name,token,expires) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET token=excluded.token,expires=excluded.expires WHERE jobs.expires<=? RETURNING token',[name,token,Date.now()+ttl,Date.now()]);return r.rowCount?{name,token}:null;},
  async releaseLease(name,token){await db.query('DELETE FROM jobs WHERE name=? AND token=?',[name,token]);},
  async close(){await db.close();}
};}
export async function createSqliteStore(path,initial){
  const {DatabaseSync}=await import('node:sqlite');const native=new DatabaseSync(path);const db=sqliteDatabase(native);
  native.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');await db.exec(SCHEMA);
  if(!native.prepare('PRAGMA table_info(app)').all().some(c=>c.name==='revision'))native.exec('ALTER TABLE app ADD COLUMN revision INTEGER NOT NULL DEFAULT 0');
  if(initial)await db.query('INSERT INTO app(id,body,revision) VALUES(1,?,0) ON CONFLICT(id) DO NOTHING',[JSON.stringify(initial)]);
  // A local connection must not interleave BEGINs while async auth/request work is running.
  let tail=Promise.resolve();const transaction=fn=>{const work=tail.then(async()=>{native.exec('BEGIN IMMEDIATE');try{const r=await fn(db);native.exec('COMMIT');return r;}catch(e){native.exec('ROLLBACK');throw e;}});tail=work.catch(()=>{});return work;};
  const serial={...db,query:(...args)=>{const work=tail.then(()=>db.query(...args));tail=work.catch(()=>{});return work;},close:async()=>{await tail;await db.close();}};
  return storeFor(serial,transaction);
}
export async function createPostgresStore(connectionString,{migrate=false,initial}={}){
  if(!connectionString)throw new Error('DATABASE_URL é obrigatório no Vercel.');
  const {Pool}=await import('pg');const pool=new Pool({...postgresConnectionOptions(connectionString),max:3,idleTimeoutMillis:5000,connectionTimeoutMillis:10000,statement_timeout:10000,application_name:'betclica'});
  pool.on('error',()=>console.error('Postgres idle connection unavailable.'));
  if(process.env.VERCEL)attachDatabasePool(pool);
  const wrap=client=>({kind:'postgres',query:(sql,values=[])=>client.query(postgresSQL(sql),values),exec:sql=>client.query(postgresSQL(sql))});
  const db={...wrap(pool),close:()=>pool.end()};
  try{if(migrate)await db.exec(SCHEMA);if(initial)await db.query('INSERT INTO app(id,body,revision) VALUES(1,?,0) ON CONFLICT(id) DO NOTHING',[JSON.stringify(initial)]);}catch(e){await pool.end();throw e;}
  const transaction=async fn=>{const client=await pool.connect();try{await client.query('BEGIN');const result=await fn(wrap(client));await client.query('COMMIT');return result;}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}};
  return storeFor(db,transaction);
}
