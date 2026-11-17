import http from 'node:http';
import {attachCrashChannel} from '../src/crash-channel.js';
import {cloudApplication} from '../src/cloud-runtime.js';
const server=http.createServer((req,res)=>{res.writeHead(426,{'Cache-Control':'no-store'});res.end();});
attachCrashChannel(server,{getApplication:cloudApplication});
export default server;
