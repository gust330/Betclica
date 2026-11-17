import {cloudApplication} from '../src/cloud-runtime.js';
export default async function handler(req,res){
 try{
  const url=new URL(req.url,'https://betclica.invalid');
  if(url.pathname==='/api/handler'){
   const path=url.searchParams.get('_bc_route');
   if(!path||!(/^\/(api|auth)\//.test(path)||path==='/healthz')){res.writeHead(404);return res.end();}
   url.searchParams.delete('_bc_route');req.url=path+(url.searchParams.size?'?'+url.searchParams.toString():'');
  }
  await (await cloudApplication()).handler(req,res);
 }catch{if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:'Serviço indisponível. Confirma a configuração e a base de dados.'}));}
}
