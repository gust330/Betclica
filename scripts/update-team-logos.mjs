// Authoring tool only: the application serves the resulting local images offline.
import {readFile,writeFile,mkdir,mkdtemp,rename,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const exec=promisify(execFile),root=fileURLToPath(new URL('../',import.meta.url));
const sources=[
  ['football','soccer','por.1'],['football','soccer','eng.1'],
  ['football','soccer','esp.1'],['football','soccer','ger.1'],
  ['football','soccer','ita.1'],['football','soccer','fra.1'],
  ['football','soccer','ned.1'],['football','soccer','uefa.champions'],
  ['football','soccer','uefa.europa'],['football','soccer','uefa.europa.conf'],
  ['basketball','basketball','nba'],['basketball','basketball','euroleague']
];
const extraNames={
  'football:437':['Porto','Futebol Clube do Porto'],
  'football:1929':['SL Benfica','S.L. Benfica'],
  'football:2994':['SC Braga','Sporting Braga'],
  'football:2250':['Sporting Lisbon','Sporting Clube de Portugal'],
  'football:5309':['Vitoria SC','Vitoria Guimaraes'],
  'basketball:13':['LA Lakers','L.A. Lakers'],
  'basketball:12':['Los Angeles Clippers'],
  'basketball:125614':['Olympiacos'],
  'basketball:125631':['Fenerbahce','Fenerbahce Beko Istanbul'],
  'basketball:125613':['Maccabi Tel Aviv'],
  'basketball:125615':['Olimpia Milano','Olimpia Milan'],
  'basketball:125621':['Baskonia'],
  'basketball:126417':['Virtus Bologna']
};
async function concurrent(items,work){
  let next=0,failure;
  await Promise.all(Array.from({length:4},async()=>{
    while(next<items.length&&!failure){const item=items[next++];try{await work(item);}catch(error){failure??=error;}}
  }));
  if(failure)throw failure;
}
async function download(url,hosts){
  const parsed=new URL(url);
  if(parsed.protocol!=='https:'||!hosts.includes(parsed.hostname))throw new Error('Untrusted asset source');
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new Error(`Source returned ${response.status}: ${url}`);
  if(Number(response.headers.get('content-length'))>3000000)throw new Error('Asset source is too large');
  const bytes=Buffer.from(await response.arrayBuffer());
  if(bytes.length>3000000)throw new Error('Asset source is too large');
  return bytes;
}
const euro=JSON.parse(await readFile(join(root,'scripts/euroleague-logo-sources.json'),'utf8'));
const euroById=new Map(euro.teams.map(team=>[team.id,team]));
const clubs=new Map();
await concurrent(sources,async([sport,apiSport,league])=>{
  const source=`https://site.api.espn.com/apis/site/v2/sports/${apiSport}/${league}/teams?limit=1000`;
  const data=JSON.parse(await download(source,['site.api.espn.com']));
  const teams=data.sports?.[0]?.leagues?.[0]?.teams;
  if(!Array.isArray(teams)||!teams.length||teams.length>1000)throw new Error(`Invalid team catalogue: ${league}`);
  for(const {team} of teams){
    if(!/^\d{1,8}$/.test(team?.id))throw new Error(`Invalid team identity: ${league}`);
    const key=sport+':'+team.id,official=league==='euroleague'?euroById.get(team.id):null;
    const names=[team.displayName,team.shortDisplayName,team.name,league==='nba'?null:team.location,official?.name,...(extraNames[key]||[])].filter(name=>typeof name==='string'&&name.length>1&&name.length<=100);
    const logos=team.logos||[];
    const candidates=official?[official.source]:[logos.find(logo=>logo.rel?.includes('dark')&&!logo.rel.includes('scoreboard'))?.href,logos.find(logo=>logo.rel?.includes('default'))?.href].filter(Boolean);
    if(!candidates.length)throw new Error(`Missing verified crest: ${team.displayName}`);
    const existing=clubs.get(key);
    if(existing){existing.names=[...new Set([...existing.names,...names])];existing.leagues.push(league);}
    else clubs.set(key,{sport,id:team.id,names:[...new Set(names)],leagues:[league],candidates});
  }
  console.log(`${league}: ${teams.length} verified team identities`);
});

const temporary=await mkdtemp(join(tmpdir(),'betclica-team-logos-'));
const destination=join(root,'public/assets/teams');await mkdir(destination,{recursive:true});
try{
  const entries=[...clubs.values()].sort((a,b)=>(a.sport+':'+a.id).localeCompare(b.sport+':'+b.id));
  await concurrent(entries,async club=>{
    let bytes,source,lastError;
    for(const candidate of club.candidates){
      try{bytes=await download(candidate,['a.espncdn.com','media-cdn.incrowdsports.com','media-cdn.cortextech.io']);source=candidate;break;}catch(error){lastError=error;}
    }
    if(!bytes)throw lastError;
    const name=`${club.sport}-${club.id}.webp`,input=join(temporary,name+'.source'),output=join(temporary,name);
    await writeFile(input,bytes);
    await exec('magick',[input,'-resize','128x128>','-strip','-quality','88',output],{timeout:20000});
    const image=await readFile(output);
    if(image.subarray(0,4).toString()!=='RIFF'||image.subarray(8,12).toString()!=='WEBP')throw new Error(`Invalid local crest: ${name}`);
    const staged=join(destination,name+'.'+process.pid+'.tmp');
    try{await writeFile(staged,image);await rename(staged,join(destination,name));}
    finally{await rm(staged,{force:true});}
    club.asset='/assets/teams/'+name;club.source=source;delete club.candidates;
  });
  const output='// Generated by scripts/update-team-logos.mjs; sources are retained for attribution.\nexport const TEAM_LOGOS='+JSON.stringify(entries,null,2)+';\n';
  const target=join(root,'public/team-logo-data.js');await writeFile(target+'.tmp',output);await rename(target+'.tmp',target);
  console.log(`Saved ${entries.length} local crests; no browser-side provider calls required.`);
}finally{await rm(temporary,{recursive:true,force:true});}
