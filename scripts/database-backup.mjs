import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {postgresConnectionOptions} from '../src/storage.js';

const columns={app:['id','body','revision'],sessions:['token','user','demo','expires'],codes:['id','email','hash','expires','attempts','created'],auth_limits:['key','count','reset'],oauth:['state','nonce','verifier','expires']};
const names=Object.keys(columns);
const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const fail=(code)=>{throw Object.assign(new Error(code),{code});};
const summary=data=>{const state=JSON.parse(data.tables.app[0].body);return {createdAt:data.createdAt,users:state.users.length,groups:state.groups.length,sessions:data.tables.sessions.length};};
function readBackup(file){
 let backup;try{backup=JSON.parse(readFileSync(file,'utf8'));}catch{fail('INVALID_BACKUP');}
 if(!backup||typeof backup!=='object'||Array.isArray(backup))fail('INVALID_BACKUP');
 const {checksum,...data}=backup;
 if(data.format!=='betclica-postgres'||data.version!==1||!Number.isSafeInteger(data.createdAt)||checksum!==digest(data)||Object.keys(data.tables||{}).sort().join()!==[...names].sort().join())fail('INVALID_BACKUP');
 for(const table of names){const rows=data.tables[table];if(!Array.isArray(rows)||rows.some(row=>!row||Object.keys(row).sort().join()!==[...columns[table]].sort().join()||Object.values(row).some(v=>typeof v!=='string'&&!(typeof v==='number'&&Number.isSafeInteger(v)))))fail('INVALID_BACKUP');}
 if(data.tables.app.length!==1||data.tables.app[0].id!==1||!/^\d+$/.test(String(data.tables.app[0].revision)))fail('INVALID_BACKUP');
 let state;try{state=JSON.parse(data.tables.app[0].body);}catch{fail('INVALID_BACKUP');}
 if(!state||!['users','groups','bets','challenges','pools','messages','ledger'].every(key=>Array.isArray(state[key]))||!state.wallets||typeof state.wallets!=='object')fail('INVALID_BACKUP');
 return data;
}
async function connect(connectionString){
 if(!connectionString)fail('DATABASE_URL_REQUIRED');
 const client=new pg.Client({...postgresConnectionOptions(connectionString),connectionTimeoutMillis:10000,statement_timeout:30000});await client.connect();return client;
}
export async function backupPostgres(file,{connectionString}={}){
 const client=await connect(connectionString);const data={format:'betclica-postgres',version:1,createdAt:Date.now(),tables:{}};
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  for(const table of names)data.tables[table]=(await client.query(`SELECT ${columns[table].map(c=>'"'+c+'"').join(',')} FROM betclica_${table}`)).rows;
  if(data.tables.app.length!==1)fail('DATABASE_NOT_INITIALIZED');
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{await client.end();}
 // Auth handshakes and personal data make this file as sensitive as the database.
 mkdirSync(dirname(resolve(file)),{recursive:true,mode:0o700});writeFileSync(file,JSON.stringify({...data,checksum:digest(data)}),{flag:'wx',mode:0o600});
 return summary(data);
}
export async function restorePostgres(file,{connectionString,apply=false}={}){
 const data=readBackup(file),client=await connect(connectionString);
 try{
  await client.query('BEGIN');await client.query("SET LOCAL lock_timeout='5s'");
  // Block account/session creation and feed writes while checking an empty target.
  await client.query('LOCK TABLE '+[...names,'jobs'].map(t=>'betclica_'+t).join(',')+' IN EXCLUSIVE MODE');
  const {rows}=await client.query('SELECT body FROM betclica_app WHERE id=1');if(!rows.length)fail('DATABASE_NOT_INITIALIZED');
  const target=JSON.parse(rows[0].body);
  if(Object.entries(target).some(([key,value])=>key!=='events'&&Array.isArray(value)&&value.length)||Object.keys(target.wallets||{}).length)fail('DESTINATION_NOT_EMPTY');
  for(const table of [...names.slice(1),'jobs'])if((await client.query(`SELECT 1 FROM betclica_${table} LIMIT 1`)).rowCount)fail('DESTINATION_NOT_EMPTY');
  if(apply){
   const app=data.tables.app[0];await client.query('UPDATE betclica_app SET body=$1,revision=$2 WHERE id=1',[app.body,app.revision]);
   for(const table of names.slice(1))for(const row of data.tables[table])await client.query(`INSERT INTO betclica_${table}(${columns[table].map(c=>'"'+c+'"').join(',')}) VALUES(${columns[table].map((_,i)=>'$'+(i+1)).join(',')})`,columns[table].map(c=>row[c]));
   await client.query('COMMIT');
  }else await client.query('ROLLBACK');
  return {applied:apply,...summary(data)};
 }catch(error){await client.query('ROLLBACK');throw error;}finally{await client.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const [action,...args]=process.argv.slice(2);if(!['backup','restore'].includes(action)||args.filter(a=>!a.startsWith('--')).length>1||args.some(a=>a.startsWith('--')&&(action!=='restore'||a!=='--apply')))fail('INVALID_ARGUMENTS');
  const file=args.find(a=>!a.startsWith('--'))||(action==='backup'?'data/backups/betclica-'+Date.now()+'.json':null);if(!file)fail('BACKUP_FILE_REQUIRED');
  const result=action==='backup'?await backupPostgres(file,{connectionString:process.env.DATABASE_URL}):await restorePostgres(file,{connectionString:process.env.DATABASE_URL,apply:args.includes('--apply')});
  console.log(JSON.stringify(result));console.log(action==='backup'?'Backup saved with owner-only permissions. Keep it outside Git and store AUTH_SECRET separately.':result.applied?'Restore committed.':'Dry run only. Add --apply to restore into this empty destination.');
 }catch(error){const code=/^[A-Z0-9_]{1,50}$/.test(error.code||'')?error.code:'UNKNOWN';console.error(`Database backup/recovery failed (${code}). No credentials or backup contents logged.`);process.exitCode=1;}
}
