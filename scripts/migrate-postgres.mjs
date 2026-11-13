import {createPostgresStore} from '../src/storage.js';
import {initialState} from '../src/application.js';

try{
 const store=await createPostgresStore(process.env.DATABASE_URL,{migrate:true,initial:initialState(false)});
 try{await store.read();console.log('Postgres schema ready. Existing data preserved.');}finally{await store.close();}
}catch{console.error('Migration failed. Check DATABASE_URL, TLS and database access. No credentials logged.');process.exitCode=1;}
