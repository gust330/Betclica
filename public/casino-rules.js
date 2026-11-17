// Versioned, public game mathematics. No player, balance or history enters a draw.
export const CASINO_VERSION=1;
export const CASINO_GAMES=[
 {id:'crash',name:'Crash',tag:'Multiplicadores',description:'Entra. Acompanha. Levanta antes da quebra.',color:'lime'},
 {id:'plinko',name:'Plinko',tag:'Clássicos',description:'Oito desvios. Um destino.',color:'coral'},
 {id:'slots',name:'Três Estrelas',tag:'Clássicos',description:'Três rolos, cinco símbolos e uma linha.',color:'gold'},
 {id:'roulette',name:'Roleta',tag:'Mesa',description:'Um número ou uma cor. Uma só roda.',color:'mint'},
 {id:'dice',name:'Dados 100',tag:'Instantâneos',description:'Define o limite antes de lançar.',color:'blue'},
 {id:'coin',name:'Cara ou Coroa',tag:'Instantâneos',description:'Duas faces. A mesma hipótese.',color:'gold'},
 {id:'wheel',name:'Roda da Sorte',tag:'Clássicos',description:'Doze setores com probabilidades iguais.',color:'rose'},
 {id:'keno',name:'Keno 20',tag:'Mesa',description:'Escolhe três. Saem cinco de vinte.',color:'blue'},
 {id:'sicbo',name:'Três Dados',tag:'Mesa',description:'Baixo, alto ou três iguais.',color:'coral'}
];
export const CRASH_TARGETS=[125,160,200,250,400,500,1000,2000,5000,10000];
export const PLINKO_PAY=[810,300,150,75,34,75,150,300,810];
export const SLOT_PAY=[5,10,15,25,40];
export const WHEEL_PAY=[0,2,0,1,0,3,0,1,0,4,0,1];
export const RED_NUMBERS=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
const check=(ok,message='Configuração do jogo inválida.')=>{if(!ok)throw new Error(message);};
export function casinoSettings(game,settings={}){
 check(CASINO_GAMES.some(g=>g.id===game)&&settings&&typeof settings==='object'&&!Array.isArray(settings));
 const allowed=({crash:['target'],dice:['threshold'],coin:['side'],roulette:['bet','number'],keno:['picks'],sicbo:['bet']})[game]||[];
 check(Object.keys(settings).every(key=>allowed.includes(key)));
 if(game==='crash'){const target=settings.target??200;check(CRASH_TARGETS.includes(target));return {target};}
 if(game==='dice'){const threshold=settings.threshold??50;check([10,25,50,75,90].includes(threshold));return {threshold};}
 if(game==='coin'){const side=settings.side??'heads';check(['heads','tails'].includes(side));return {side};}
 if(game==='roulette'){const bet=settings.bet??'red';check(['red','black','even','odd','number'].includes(bet));if(bet==='number'){const number=settings.number??0;check(Number.isInteger(number)&&number>=0&&number<=36);return {bet,number};}check(settings.number===undefined);return {bet};}
 if(game==='keno'){const picks=settings.picks??[3,9,17];check(Array.isArray(picks)&&picks.length===3&&new Set(picks).size===3&&picks.every(n=>Number.isInteger(n)&&n>=1&&n<=20));return {picks:[...picks].sort((a,b)=>a-b)};}
 if(game==='sicbo'){const bet=settings.bet??'low';check(['low','high','triple'].includes(bet));return {bet};}
 return {};
}
export function resolveCasino(game,settings,integer){
 const p=casinoSettings(game,settings);let outcome,num=0,den=1;
 if(game==='coin'){outcome={side:integer(2)===0?'heads':'tails'};num=outcome.side===p.side?2:0;}
 if(game==='dice'){const roll=integer(10000);outcome={roll};num=roll<p.threshold*100?100:0;den=p.threshold;}
 if(game==='crash'){const draw=integer(1000000),point=Math.floor(100000000/(draw+1));outcome={draw,point};num=point>=p.target?p.target:0;den=100;}
 if(game==='slots'){const reels=Array.from({length:3},()=>integer(5)),same=reels.every(n=>n===reels[0]);outcome={reels};if(same)num=SLOT_PAY[reels[0]];else if(new Set(reels).size===2){num=1;den=2;}}
 if(game==='plinko'){const path=Array.from({length:8},()=>integer(2)),bucket=path.reduce((a,b)=>a+b,0);outcome={path,bucket};num=PLINKO_PAY[bucket];den=100;}
 if(game==='wheel'){const sector=integer(12);outcome={sector};num=WHEEL_PAY[sector];}
 if(game==='roulette'){const number=integer(37);outcome={number};const win=p.bet==='number'?number===p.number:number!==0&&(p.bet==='red'?RED_NUMBERS.includes(number):p.bet==='black'?!RED_NUMBERS.includes(number):p.bet==='even'?number%2===0:number%2===1);num=win?37:0;den=p.bet==='number'?1:18;}
 if(game==='keno'){const pool=Array.from({length:20},(_,i)=>i+1),draw=[];for(let i=0;i<5;i++)draw.push(pool.splice(integer(pool.length),1)[0]);draw.sort((a,b)=>a-b);const matches=p.picks.filter(n=>draw.includes(n)).length;outcome={draw,matches};num=matches===3?54:matches===2?4:0;}
 if(game==='sicbo'){const dice=Array.from({length:3},()=>integer(6)+1),sum=dice.reduce((a,b)=>a+b,0),triple=dice.every(n=>n===dice[0]);outcome={dice,sum};num=p.bet==='triple'?(triple?36:0):p.bet==='low'?(sum<=10?2:0):sum>=11?2:0;}
 return {outcome,num,den};
}
export function casinoPayout(stake,result){
 check(Number.isSafeInteger(stake)&&stake>0&&stake<=10000000,'A entrada deve ser entre 0,01 € e 100 000 €.');
 const payout=Number(BigInt(stake)*BigInt(result.num)/BigInt(result.den));check(Number.isSafeInteger(payout),'Retorno inválido.');return payout;
}
// Rejection sampling avoids the bias of reducing an arbitrary 32-bit word modulo n.
export function uniformInteger(word,max){
 check(Number.isInteger(max)&&max>0&&max<=1000000);const limit=Math.floor(4294967296/max)*max;
 let value;do{value=word();check(Number.isInteger(value)&&value>=0&&value<4294967296,'Entropia inválida.');}while(value>=limit);
 return value%max;
}
export const casinoMessage=(id,clientSeed,cursor,version=1)=>`betclica-casino:v${version}:${id}:${clientSeed}:${cursor}`;
export const casinoCanonical=value=>Array.isArray(value)?'['+value.map(casinoCanonical).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+casinoCanonical(value[key])).join(',')+'}':JSON.stringify(value);
