import {createPostgresStore} from '../src/storage.js';
import {initialState} from '../src/application.js';

try{
 const store=await createPostgresStore(process.env.DATABASE_URL,{migrate:true,initial:initialState(false)});
 try{await store.read();console.log('Postgres schema ready. Existing data preserved.');}finally{await store.close();}
}catch(error){
 const code=/^[A-Z0-9_]{1,50}$/.test(error.code||'')?error.code:'UNKNOWN';
 console.error(`Migration failed (${code}). No credentials logged.`);
 if(['SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY'].includes(code))console.error('Download the database provider CA certificate and set DATABASE_SSL_CA to its PEM contents. Keep TLS verification enabled.');
 else console.error('Check DATABASE_URL, database access and DATABASE_SSL_CA if configured.');
 process.exitCode=1;
}
