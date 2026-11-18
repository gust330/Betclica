import {CRASH_CLOCK_MS,CRASH_MAX,crashTime,crashMultiplier} from './crash-rules.js';
// Game motion explains a settled draw. It never selects or changes an outcome.
export function crashContinuation(record,elapsed=0,from=record.finishedAt){
  const endAt=crashTime(record.startedAt,Math.min(record.outcome.point,CRASH_MAX),record.version);
  const now=Math.min(endAt,from+Math.max(0,elapsed)),done=now>=endAt;
  return {now,done,crashed:done&&record.outcome.point<=CRASH_MAX,value:crashMultiplier(record.startedAt,now,record.version)};
}
export function crashScene(startedAt,now,value,version=3,markedAt){
  const elapsed=Math.max(0,now-startedAt),width=Math.max(8000,elapsed*1.15),ceiling=Math.max(2,value/100*1.3),baseline=version===3?0:1;
  const point=t=>[24+270*t/width,173-147*(Math.exp(t/CRASH_CLOCK_MS)-1)/(ceiling-baseline)];
  const points=Array.from({length:25},(_,i)=>point(elapsed*i/24));
  const cashout=markedAt!==undefined&&markedAt<=now?point(Math.max(0,markedAt-startedAt)):null;
  return {path:points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)).join(' '),x:points.at(-1)[0],y:points.at(-1)[1],cashout};
}
export const casinoMotionDuration = id => ({plinko:2000,slots:2000,roulette:2600,wheel:2200,coin:1700,dice:1500,keno:2100,sicbo:1700})[id] || 0;
export function casinoSymbol(n,x=0,y=0,size=40) {
  const shapes=[`<path d="M-13 0a8 8 0 1 0 14 5M1-3a8 8 0 1 0 13 8M-5-5 2-21l9 15M2-21q12-4 17 2"/>`,`<path d="m0-20 19 20-19 20-19-20Z"/>`,`<path d="m0-20 5 14 15 0-12 9 4 15-12-9-12 9 4-15-12-9h15Z"/>`,`<path d="M-15-15h30L0 20M-10-8h20"/>`,`<circle r="19"/><path d="M0-12v24M-12 0h24"/>`];
  return `<g transform="translate(${x} ${y}) scale(${size/40})" stroke="currentColor" stroke-width="3" stroke-linejoin="round">${shapes[n]}</g>`;
}
export function dicePips(n) {
  const points=({1:[[0,0]],2:[[-15,-15],[15,15]],3:[[-15,-15],[0,0],[15,15]],4:[[-15,-15],[15,-15],[-15,15],[15,15]],5:[[-15,-15],[15,-15],[0,0],[-15,15],[15,15]],6:[[-15,-17],[15,-17],[-15,0],[15,0],[-15,17],[15,17]]})[n];
  return points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5" fill="currentColor"/>`).join('');
}
export function mountCasinoMotion(stage,record,elapsed=0) {
  const art=stage.querySelector('.casino-art'),animations=[];
  const ease=getComputedStyle(document.documentElement).getPropertyValue('--ease').trim()||'cubic-bezier(.23,1,.32,1)';
  let frame=0,stopped=false,lastStep=-1;
  const start=performance.now()-elapsed;
  const kenoOrder=[...(record.outcome.draw||[])];
  const presentation=record.id.replace(/-/g,'');
  for(let i=kenoOrder.length-1;i>0;i--){const j=parseInt(presentation.slice(i*2,i*2+2),16)%(i+1);[kenoOrder[i],kenoOrder[j]]=[kenoOrder[j],kenoOrder[i]];}
  function animate(el,keyframes,duration,delay=0,easing=ease) {
    if(!el)return;
    const animation=el.animate(keyframes,{duration,delay,easing,fill:'both'});
    animation.currentTime=elapsed;animations.push(animation);
  }
  if(record.game==='slots') {
    art.querySelectorAll('.slot-strip').forEach((strip,i)=>{
      const end=35+record.outcome.reels[i];
      strip.innerHTML=Array.from({length:41},(_,j)=>casinoSymbol(j%5,0,j*110,48)).join('');
      animate(strip,[{transform:'translateY(0)'},{transform:`translateY(${-end*110}px)`}],1400+i*300);
    });
  } else if(['roulette','wheel'].includes(record.game)) {
    const order=record.game==='roulette'?[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]:Array.from({length:12},(_,i)=>i);
    const index=order.indexOf(record.game==='roulette'?record.outcome.number:record.outcome.sector),rotation=-(index+.5)*360/order.length;
    animate(art.querySelector('.casino-wheel'),[{transform:'translate(160px,100px) rotate(-1080deg)'},{transform:`translate(160px,100px) rotate(${rotation}deg)`}],casinoMotionDuration(record.game));
    animate(art.querySelector('.roulette-ball-track'),[{transform:'translate(160px,100px) rotate(1440deg)'},{transform:'translate(160px,100px) rotate(0deg)'}],2600);
  } else if(record.game==='coin') {
    const end=record.outcome.side==='heads'?1080:1260;
    animate(art.querySelector('.casino-coin'),[
      {transform:'translateY(0) rotateY(0deg)'},
      {transform:`translateY(-36px) rotateY(${end*.44}deg)`,offset:.38},
      {transform:`translateY(0) rotateY(${end}deg)`}
    ],1700,0,'cubic-bezier(.77,0,.175,1)');
  } else if(record.game==='plinko') {
    const ball=art.querySelector('.plinko-ball');let x=160;
    const frames=[{transform:'translate(0px,-167px)',offset:0}];
    for(let row=0;row<8;row++) {
      const previous=x;x+=record.outcome.path[row]?11.5:-11.5;
      frames.push({transform:`translate(${previous-160}px,${25+row*18-176}px)`,offset:(row+.35)/9});
      frames.push({transform:`translate(${x-160}px,${37+row*18-176}px)`,offset:(row+1)/9});
    }
    frames.push({transform:`translate(${x-160}px,0px)`,offset:1});
    animate(ball,frames,2000,0,'linear');
    const returns=stage.querySelectorAll('.plinko-returns li');
    animate(returns[record.outcome.bucket],[{opacity:.5},{opacity:1}],160,1840);
  } else if(record.game==='sicbo') {
    art.querySelectorAll('.die-motion').forEach((die,i)=>animate(die,[
      {transform:'translate(-12px,-18px) rotate(-150deg)'},
      {transform:'translate(5px,-8px) rotate(30deg)',offset:.7},
      {transform:'translate(0,0) rotate(0deg)'}
    ],1100+i*300));
  } else if(record.game==='dice') {
    animate(art.querySelector('.dice-marker'),[{transform:'translateX(-115px)'},{transform:'translateX(115px)',offset:.25},{transform:'translateX(-80px)',offset:.5},{transform:`translateX(${35+record.outcome.roll/10000*250-160}px)`}],1500);
  }
  function tick() {
    if(stopped)return;
    const time=Math.max(0,performance.now()-start),step=Math.floor(time/80);
    if(step!==lastStep) {
      lastStep=step;
      if(record.game==='dice') {
        const text=art.querySelector('.dice-number');
        if(text)text.textContent=(Math.min(time,1500)<1450?((step*1733+7919)%10000)/100:record.outcome.roll/100).toFixed(2);
      } else if(record.game==='sicbo') {
        art.querySelectorAll('.dice-pips').forEach((pips,i)=>{pips.innerHTML=dicePips(time<1100+i*300?[1,4,2,6,3,5][(step+i)%6]:record.outcome.dice[i]);});
      } else if(record.game==='keno') {
        const count=Math.min(5,Math.max(0,Math.floor((time-300)/330)+1));
        art.querySelectorAll('.keno-cell').forEach(cell=>{
          const n=Number(cell.dataset.number),hit=kenoOrder.slice(0,count).includes(n);
          cell.classList.toggle('keno-drawn',hit);cell.classList.toggle('keno-match',hit&&record.settings.picks.includes(n));
        });
        art.querySelectorAll('.keno-draw-number').forEach((el,i)=>{el.textContent=i<count?kenoOrder[i]:'·';});
      } else if(record.game==='plinko') {
        const row=Math.min(7,Math.floor(time/2000*9));let col=0;
        for(let i=0;i<row;i++)col+=record.outcome.path[i];
        art.querySelectorAll('.plinko-peg').forEach(peg=>peg.classList.toggle('peg-contact',Number(peg.dataset.row)===row&&Number(peg.dataset.col)===col));
      }
    }
    if(time<casinoMotionDuration(record.game))frame=requestAnimationFrame(tick);
  }
  tick();
  return ()=>{stopped=true;cancelAnimationFrame(frame);animations.forEach(a=>a.cancel());};
}
