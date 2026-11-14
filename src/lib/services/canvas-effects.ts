import type { Rect } from './canvas-layout.ts';
import type { ClearEffect } from './game-effects.ts';
import { clearTitle } from './game-effects.ts';
import { seededRandom, mixSeed } from './game-random.ts';
const colors:Record<string,string>={mint:'#b8ef80',purple:'#bf9aff',orange:'#ffc486',blue:'#8abaff',pink:'#ffa6d0',yellow:'#f3f29b',cyan:'#95ffff',garbage:'#ff7d92'};
const font='system-ui, -apple-system, "Malgun Gothic", sans-serif';
export function effectShake(effects:ClearEffect[],reduced:boolean){
 if(reduced)return {x:0,y:0};
 const effect=effects.at(-1);if(!effect||effect.age>250||effect.event.count===1&&effect.event.chain===1)return {x:0,y:0};
 const strength=Math.min(3,effect.event.count*.7+effect.event.chain*.3)*(1-effect.age/250);
 return {x:Math.sin(effect.age*.11)*strength,y:Math.cos(effect.age*.08)*strength*.6};
}
export function renderClearEffects(ctx:CanvasRenderingContext2D,board:Rect,effects:ClearEffect[],reduced:boolean){
 const cell=board.width/10;
 ctx.save();
 for(const effect of effects){
  const {event,age}=effect;
  const burst=Math.max(0,1-age/430);
  if(burst>0){
   ctx.save();ctx.beginPath();ctx.rect(board.x,board.y,board.width,board.height);ctx.clip();
   for(const row of event.rows){
    const y=board.y+row.y*cell;
    if(reduced){ctx.strokeStyle=`rgba(199,255,135,${burst*.6})`;ctx.strokeRect(board.x,y,board.width,cell);continue;}
    const gradient=ctx.createLinearGradient(board.x,y,board.x+board.width,y);gradient.addColorStop(0,'#8cfaff00');gradient.addColorStop(.5,`rgba(226,255,242,${burst*.85})`);gradient.addColorStop(1,'#baff9800');ctx.fillStyle=gradient;ctx.fillRect(board.x,y,board.width,cell);
    ctx.fillStyle=`rgba(230,255,255,${burst})`;ctx.fillRect(board.x,y+cell*.45,board.width,Math.max(1,cell*.1*burst));
   }
   ctx.restore();
  }
  if(!reduced&&age<850){
   const random=seededRandom(mixSeed(event.id,137));
   const t=age/1000;
   for(const row of event.rows)for(let i=0;i<18;i++){
    const x0=board.x+random()*board.width,y0=board.y+(row.y+.5)*cell;
    const vx=(random()-.5)*board.width*1.7,vy=-40-random()*190;
    const size=1+random()*3;
    ctx.globalAlpha=Math.max(0,1-age/850)*.9;ctx.fillStyle=colors[row.colors[i%10]]??'#caffaa';
    ctx.fillRect(x0+vx*t,y0+vy*t+200*t*t,size,size);
   }
   ctx.globalAlpha=1;
  }
 }
 // The newest result is the headline; old bursts can finish without text piling up.
 const effect=effects.at(-1);
 if(effect){
  const {event,age,duration}=effect;
  const opacity=Math.min(1,age/65)*Math.min(1,(duration-age)/350);
  const pop=reduced?1:1+Math.max(0,1-age/190)*.16;
  const cx=board.x+board.width/2,cy=board.y+board.height*.36-(reduced?0:Math.min(18,age/70));
  const titleSize=Math.max(18,Math.min(40,board.width*.13));
  ctx.save();ctx.translate(cx,cy);ctx.scale(pop,pop);ctx.globalAlpha=opacity;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.shadowColor=event.count>1?'#a58aff':'#b8ef80';ctx.shadowBlur=reduced?0:22;
  ctx.font=`900 ${titleSize}px ${font}`;ctx.lineWidth=5;ctx.strokeStyle='#08111de6';ctx.strokeText(clearTitle(event.count),0,0);ctx.fillStyle=event.count>1?'#dfceff':'#d7ffb0';ctx.fillText(clearTitle(event.count),0,0);ctx.shadowBlur=0;
  ctx.font=`800 ${Math.max(13,titleSize*.58)}px ${font}`;
  if(event.chain>1){ctx.fillStyle='#ffdb92';ctx.strokeText(`${event.combo}줄 COMBO`,0,titleSize*.95);ctx.fillText(`${event.combo}줄 COMBO`,0,titleSize*.95);}
  ctx.font=`600 ${Math.max(10,titleSize*.36)}px ${font}`;ctx.fillStyle='#dcf5ff';ctx.fillText(`+${event.scoreGain.toLocaleString()}  ·  +${event.count*2} XP`,0,titleSize*(event.chain>1?1.8:1));
  ctx.restore();
  if(event.levelAfter>event.levelBefore){
   ctx.globalAlpha=opacity;ctx.fillStyle='#9cf6ff';ctx.textAlign='center';ctx.font=`800 ${Math.max(13,board.width*.065)}px ${font}`;ctx.fillText(`LEVEL UP  /  ${event.levelAfter}`,cx,board.y+board.height*.16);ctx.globalAlpha=1;
  }
 }
 ctx.restore();
}
