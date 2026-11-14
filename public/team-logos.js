import {TEAM_LOGOS} from './team-logo-data.js';

const normalize=value=>String(value||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const identities=new Map(),names=new Map();
for(const team of TEAM_LOGOS){
  identities.set(team.sport+':'+team.id,team.asset);
  for(const name of team.names){
    const key=team.sport+':'+normalize(name);
    // A shared city or nickname must never pick an arbitrary club's crest.
    if(!names.has(key))names.set(key,team.asset);
    else if(names.get(key)!==team.asset)names.set(key,null);
  }
}

export function teamLogo(event,side){
  if(!['home','away'].includes(side)||!['football','basketball'].includes(event?.sport))return null;
  const prefix=side==='home'?'providerHome':'providerAway';
  const identity=String(event[prefix+'Id']||'').match(/^espn\.(soccer|basketball):(\d{1,8})$/);
  const namespace=event.sport==='football'?'soccer':'basketball';
  if(identity?.[1]===namespace){
    const asset=identities.get(event.sport+':'+identity[2]);
    if(asset)return asset;
  }
  for(const name of [event[side],event[prefix+'Key']]){
    const asset=names.get(event.sport+':'+normalize(name));
    if(asset)return asset;
  }
  return null;
}
