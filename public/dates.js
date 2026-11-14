export const fixtureDateKey=value=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Lisbon'}).format(value);
export const fixtureDateLabel=(value,options)=>new Intl.DateTimeFormat('pt-PT',{...options,timeZone:'Europe/Lisbon'}).format(typeof value==='string'?new Date(value):value);
