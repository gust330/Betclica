import {WebSocketServer,WebSocket} from 'ws';

// Reuse the real HTTP boundary in process: cookie/session revocation, owner,
// origin, season, rate limits and executeOnce all have one implementation.
async function invoke(app,request,{url,method='GET',body,opening=false,onCashoutCommitted}){
 const headers={...request.headers,'x-bancada-client':'web'};delete headers['x-betclica-live-open'];if(opening)headers['x-betclica-live-open']='1';
 let status=503,value={error:'Serviço indisponível.'},timing='';
 const response={headersSent:false,setHeader(name,value){if(name.toLowerCase()==='server-timing')timing=value;},writeHead(code,headers={}){status=code;this.headersSent=true;for(const [name,value]of Object.entries(headers))this.setHeader(name,value);},end(raw){value=JSON.parse(raw||'{}');}};
 await app.handler({method,url,headers,body,socket:request.socket},response,{onCashoutCommitted});
 return {status,body:value,timing};
}
export function attachCrashChannel(server,{getApplication,interval=150,maxAge=45000}={}){
 const wss=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false});
 const reject=(socket,status)=>{socket.end(`HTTP/1.1 ${status} Rejected\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);};
 const upgrade=async(req,socket,head)=>{
  socket.on('error',()=>{});
  try{
   const url=new URL(req.url,'http://local.invalid');
   if(!['/api/casino/live','/api/crash-live'].includes(url.pathname))return reject(socket,404);
   const app=await getApplication();if(!app.allowsOrigin(req))return reject(socket,403);
   if(wss.clients.size>=128)return reject(socket,503);
   const group=url.searchParams.get('group'),id=url.searchParams.get('id');if(!group||!id||group.length>80||id.length>80)return reject(socket,400);
   const path='/api/casino/round?live=1&group='+encodeURIComponent(group)+'&id='+encodeURIComponent(id),initial=await invoke(app,req,{url:path,opening:true});
   if(initial.status!==200)return reject(socket,initial.status);
   if(!['running','settled'].includes(initial.body.round?.status)||initial.body.round.game!=='crash')return reject(socket,409);
   if(socket.destroyed)return;
   wss.handleUpgrade(req,socket,head,ws=>{wss.emit('connection',ws,req);serve(ws,app,req,{group,id,path,initial});});
  }catch{if(!socket.destroyed)reject(socket,503);}
 };
 function serve(ws,app,req,{group,id,path,initial}){
  let sequence=0,pollTimer,closed=false,inFlight=false,roundEnded=false,requests=0,windowAt=performance.now(),seen=0;
  const expiry=setTimeout(()=>ws.close(1012,'Reconnect'),maxAge);expiry.unref?.();
  const send=message=>{if(closed||ws.readyState!==WebSocket.OPEN)return false;if(ws.bufferedAmount>65536){ws.close(1013,'Slow connection');return false;}ws.send(JSON.stringify(message));return true;};
  const snapshot=response=>{
   if(response.status!==200){send({type:'error',status:response.status});ws.close(response.status===401||response.status===403||response.status===404?1008:1013,'Resync');return;}
   if(roundEnded)return;
   roundEnded=response.body.round.status==='settled';
   send({type:'round',sequence:++sequence,...response});
   if(response.body.round.status==='running')pollTimer=setTimeout(poll,interval);
  };
  async function poll(){if(closed)return;try{snapshot(await invoke(app,req,{url:path}));}catch{ws.close(1013,'Resync');}}
  ws.on('message',async(raw,binary)=>{
   if(closed)return;
   if(binary){ws.close(1008,'Invalid message');return;}
   let message;try{message=JSON.parse(raw.toString());}catch{ws.close(1008,'Invalid message');return;}
   if(performance.now()-windowAt>=1000){windowAt=performance.now();requests=0;}
   if(++requests>8||++seen>120){ws.close(1008,'Rate limit');return;}
   const requestId=message?.requestId;
   if(typeof requestId!=='string'||requestId.length>80){ws.close(1008,'Invalid request');return;}
   const command=message.command;
   if(message.type!=='cashout'||!command||command.type!=='casinoCrashCashout'||command.group!==group||command.round!==id){send({type:'ack',requestId,status:400,body:{error:'Pedido de levantamento inválido.'}});return;}
   if(inFlight){send({type:'ack',requestId,status:429,body:{error:'A confirmar o levantamento.',retryable:true}});return;}
   inFlight=true;
   try{send({type:'ack',requestId,...await invoke(app,req,{url:'/api/command',method:'POST',body:command,
    onCashoutCommitted:round=>{
     // Send the receipt ahead of the larger wallet/ranking acknowledgement.
     clearTimeout(pollTimer);snapshot({status:200,body:{round}});
    }})});}
   catch{send({type:'ack',requestId,status:503,body:{error:'Confirmação indisponível.',retryable:true}});}
   finally{inFlight=false;}
  });
  ws.on('error',()=>{});ws.on('close',()=>{closed=true;clearTimeout(pollTimer);clearTimeout(expiry);});
  snapshot(initial);
 }
 server.on('upgrade',upgrade);
 return {async close(){server.off('upgrade',upgrade);for(const socket of wss.clients)socket.terminate();await new Promise(resolve=>wss.close(resolve));}};
}
