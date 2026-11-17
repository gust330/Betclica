const stages=new Set(['input_delay','dispatch','roundtrip','presentation','server_total','cashout_total','storage_wait','mutation','snapshot','auth','state_read','request_gate']);
export function createCrashMetrics(limit=100){
 const samples=[];
 function record(stage,ms,transport='http'){if(!stages.has(stage)||!Number.isFinite(ms)||ms<0)return;samples.push({stage,ms,transport:['http','socket','http-fallback'].includes(transport)?transport:'http'});if(samples.length>limit)samples.splice(0,samples.length-limit);}
 function server(value,transport){for(const part of String(value||'').split(',')){const match=part.trim().match(/^(\w+);dur=([\d.]+)$/);if(match)record(match[1],Number(match[2]),transport);}}
 function summary(){const result={};for(const stage of stages){const values=samples.filter(s=>s.stage===stage).map(s=>s.ms).sort((a,b)=>a-b);if(values.length)result[stage]={count:values.length,p50:values[Math.ceil(values.length*.5)-1],p95:values[Math.ceil(values.length*.95)-1],p99:values[Math.ceil(values.length*.99)-1]};}return {samples:samples.map(s=>({...s})),summary:result};}
 return {record,server,summary};
}
export const crashMetrics=createCrashMetrics();
