import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {postgresConnectionOptions} from '../src/storage.js';
import {upgradeState} from '../src/leagues.js';

export async function importSqlite(file,{connectionString,apply=false}={}){
 if(!connectionString)throw new Error('DATABASE_URL is required.');
 const source=new DatabaseSync(resolve(file),{readOnly:true});let state,sessions;
 try{
  source.exec('BEGIN');
  const row=source.prepare('SELECT body FROM app WHERE id=1').get();if(!row)throw new Error('Source database has no application state.');
  state=upgradeState(JSON.parse(row.body));
  sessions=source.prepare('SELECT token,user,demo,expires FROM sessions WHERE expires>?').all(Date.now());
  source.exec('COMMIT');
 }finally{source.close();}
 const counts={users:state.users.length,groups:state.groups.length,bets:state.bets.length,messages:state.messages.length,sessions:sessions.length};
 const client=new pg.Client({...postgresConnectionOptions(connectionString),connectionTimeoutMillis:10000,statement_timeout:30000});
 await client.connect();
 try{
  await client.query('BEGIN');
  const {rows}=await client.query('SELECT body FROM betclica_app WHERE id=1 FOR UPDATE');
  if(!rows.length)throw new Error('Run npm run db:migrate first.');
  const target=JSON.parse(rows[0].body);
  if(['users','groups','bets','challenges','pools','messages','ledger','votes','awards','audit'].some(key=>target[key]?.length)||Object.keys(target.wallets||{}).length)throw new Error('Destination contains application data; refusing to overwrite.');
  // Hold auth tables too: an account login must not race the one-time import.
  await client.query('LOCK TABLE betclica_sessions,betclica_codes,betclica_oauth IN EXCLUSIVE MODE');
  for(const table of ['betclica_sessions','betclica_codes','betclica_oauth'])if((await client.query(`SELECT 1 FROM ${table} LIMIT 1`)).rowCount)throw new Error('Destination has authentication activity; refusing to overwrite.');
  if(apply){
   await client.query('UPDATE betclica_app SET body=$1,revision=revision+1 WHERE id=1',[JSON.stringify(state)]);
   for(const session of sessions)await client.query('INSERT INTO betclica_sessions(token,"user",demo,expires) VALUES($1,$2,$3,$4)',[session.token,session.user,session.demo,session.expires]);
   await client.query('COMMIT');
  }else await client.query('ROLLBACK');
  return {applied:apply,...counts};
 }catch(error){await client.query('ROLLBACK');throw error;}finally{await client.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
 const args=process.argv.slice(2);if(args.some(a=>a.startsWith('--')&&a!=='--apply'))throw new Error('Usage: npm run db:import -- [source.sqlite] [--apply]');
 const result=await importSqlite(args.find(a=>!a.startsWith('--'))||'data/bancada.sqlite',{connectionString:process.env.DATABASE_URL,apply:args.includes('--apply')});
 console.log(JSON.stringify(result));console.log(result.applied?'Import committed. Source unchanged.':'Dry run only. Add --apply to commit.');
 }catch(error){console.error(error.code?'Import failed. Check the source file, DATABASE_URL, TLS and database access. No credentials logged.':error.message);process.exitCode=1;}
}
