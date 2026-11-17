import http from 'node:http';
import {createApplication} from './application.js';
import {attachCrashChannel} from './crash-channel.js';
const app=await createApplication();
const port=Number(process.env.PORT||4173),host=process.env.HOST||'127.0.0.1';
const server=http.createServer((req,res)=>app.handler(req,res).catch(()=>{if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Serviço indisponível.'}));}));
const crashChannel=attachCrashChannel(server,{getApplication:async()=>app});
let feed,maintenance;
server.listen(port,host,()=>{console.log(`Betclica · http://${host}:${port} · local`);if(process.env.ODDS_API_KEY||process.env.PROPLINE_API_KEY||process.env.SPORTS_FEED_URL){app.syncFeed().catch(()=>{});feed=setInterval(()=>app.syncFeed().catch(()=>{}),Math.max(720,Number(process.env.FEED_REFRESH_SECONDS)||720)*1000);feed.unref();}maintenance=setInterval(()=>app.maintenance().catch(()=>{}),60000);maintenance.unref();});
server.on('error',e=>{console.error('Não foi possível iniciar o servidor:',e.code);process.exitCode=1;app.close();});
async function close(){clearInterval(feed);clearInterval(maintenance);await crashChannel.close();server.close(async()=>{await app.close();process.exit(0);});}
process.on('SIGTERM',close);process.on('SIGINT',close);
