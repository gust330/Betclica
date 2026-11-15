export const fixtureDateKey=value=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Lisbon'}).format(value);
export const fixtureDateLabel=(value,options)=>new Intl.DateTimeFormat('pt-PT',{...options,timeZone:'Europe/Lisbon'}).format(typeof value==='string'?new Date(value):value);
export const chronologicalFixtures=events=>events.slice().sort((a,b)=>a.start-b.start||String(a.id).localeCompare(String(b.id)));
export function fixtureDays(events){
 const counts=new Map();
 for(const event of events){const key=fixtureDateKey(event.start);counts.set(key,(counts.get(key)||0)+1);}
 return [...counts].sort(([a],[b])=>a.localeCompare(b)).map(([key,count])=>({key,count}));
}
