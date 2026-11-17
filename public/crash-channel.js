// Transport only. Payouts and durable operation replay remain on the server.
export function createCrashChannel({WebSocketClass=globalThis.WebSocket,location=globalThis.location,now=()=>performance.now()}={}){
 let binding=null,socket=null,receive=null,generation=0,sequence=0,ended=false,last=-Infinity,retryTimer=0,watchdog=0,attempts=0,counter=0;
 const pending=new Map();
 const uncertain=()=>new Error('A confirmação do levantamento pode ter sido registada.');
 function disconnect(){clearTimeout(retryTimer);clearTimeout(watchdog);retryTimer=0;watchdog=0;const old=socket;socket=null;last=-Infinity;for(const request of pending.values()){clearTimeout(request.timer);request.reject(uncertain());}pending.clear();old?.close();}
 function stop(){generation++;binding=null;receive=null;disconnect();}
 function connect(){
  if(!binding||!WebSocketClass)return;
  const token=generation,url=new URL('/api/casino/live',location.href);url.protocol=url.protocol==='https:'?'wss:':'ws:';url.search=new URLSearchParams(binding);
  let current;try{current=new WebSocketClass(url.href);}catch{reconnect(token);return;}socket=current;sequence=0;ended=false;
  current.addEventListener('message',event=>{
   if(token!==generation||socket!==current)return;
   let message;try{message=JSON.parse(event.data);}catch{return;}
   if(message.type==='round'&&message.status===200&&Number.isSafeInteger(message.sequence)&&message.sequence>sequence&&message.body?.round?.id===binding.id){sequence=message.sequence;last=now();ended=message.body.round.status!=='running';attempts=0;receive?.(message.body);}
   if(message.type==='ack'&&typeof message.requestId==='string'&&pending.has(message.requestId)){
    const request=pending.get(message.requestId);pending.delete(message.requestId);clearTimeout(request.timer);request.resolve(message);
   }
   if(message.type==='error')current.close();
  });
  current.addEventListener('close',()=>{if(token!==generation||socket!==current)return;disconnect();reconnect(token);});
  current.addEventListener('error',()=>{if(socket===current)current.close();});
  // Some networks leave a dead connection nominally OPEN. Force a resync.
  function check(){if(token!==generation||socket!==current)return;if(now()-(Number.isFinite(last)?last:opened)>2500){current.close();return;}watchdog=setTimeout(check,1000);}
  const opened=now();watchdog=setTimeout(check,1000);
 }
 function reconnect(token){if(token!==generation||!binding)return;const delay=Math.min(5000,250*2**Math.min(attempts++,5));retryTimer=setTimeout(()=>{retryTimer=0;if(token===generation)connect();},delay);}
 function healthy(){return !!binding&&!ended&&socket?.readyState===1&&now()-last<=1500;}
 function watch(next,onRound){
  if(binding?.group===next.group&&binding?.id===next.id){receive=onRound;return stop;}
  stop();binding={group:next.group,id:next.id};receive=onRound;attempts=0;connect();return stop;
 }
 function request(command){
  if(command.type!=='casinoCrashCashout'||!healthy()||command.group!==binding.group||command.round!==binding.id||socket.bufferedAmount>65536)return null;
  const requestId=String(++counter),current=socket;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(requestId);reject(uncertain());if(socket===current)current.close();},1200);
   pending.set(requestId,{resolve,reject,timer});
   try{current.send(JSON.stringify({type:'cashout',requestId,command}));}catch{clearTimeout(timer);pending.delete(requestId);reject(uncertain());}
  });
 }
 return {watch,request,healthy,stop};
}
