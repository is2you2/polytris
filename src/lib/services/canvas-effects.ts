import type { Rect } from './canvas-layout.ts';
import type { ClearEffect } from './game-effects.ts';
import { partyBurst, partyColors } from './party-art.ts';
const font='"Courier New", monospace';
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
  // Preserve the cleared rows briefly so the removal reads before the stack settles.
  if(age<300){
   ctx.save();
   for(const row of event.rows){
    const y=board.y+row.y*cell;
    const remaining=reduced?1:Math.max(0,1-Math.max(0,age-100)/200);
    for(let x=0;x<10;x++){
     ctx.globalAlpha=Math.max(0,1-age/300);
     ctx.fillStyle=age<100?'#fff4dc':x%2?'#ffa4c5':'#ffe2a4';
     const inset=(1-remaining)*cell/2;
     ctx.fillRect(board.x+x*cell+inset,y+inset,cell*remaining,cell*remaining);
    }
    ctx.globalAlpha=Math.max(0,1-age/300);ctx.strokeStyle='#fff5de';ctx.lineWidth=2;ctx.strokeRect(board.x+1,y+1,board.width-2,cell-2);
   }
   ctx.restore();
  }
  const burst=Math.max(0,1-age/430);
  if(burst>0){
   ctx.save();ctx.beginPath();ctx.rect(board.x,board.y,board.width,board.height);ctx.clip();
   for(const row of event.rows){
    const y=board.y+row.y*cell;
    if(reduced){ctx.strokeStyle=`rgba(199,255,135,${burst*.6})`;ctx.strokeRect(board.x,y,board.width,cell);continue;}
    const gradient=ctx.createLinearGradient(board.x,y,board.x+board.width,y);gradient.addColorStop(0,'#ff9fc400');gradient.addColorStop(.5,`rgba(255,225,177,${burst*.65})`);gradient.addColorStop(1,'#bda6ff00');ctx.fillStyle=gradient;ctx.fillRect(board.x,y,board.width,cell);
    ctx.fillStyle=`rgba(255,236,203,${burst*.85})`;ctx.fillRect(board.x,y+cell*.45,board.width,Math.max(1,cell*.1*burst));
   }
   ctx.restore();
  }
  if(!reduced){
   partyBurst(ctx,board,event.id,age,Math.min(4,event.count+Math.floor(event.chain/2)));
   if(event.count>1||event.chain>1){
    const progress=Math.min(1,age/650),radius=board.width*.58*progress;
    ctx.save();ctx.globalAlpha=Math.max(0,1-progress)*.55;ctx.strokeStyle=partyColors[event.count%partyColors.length];ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(board.x+board.width/2,board.y+board.height*.34,radius,0,Math.PI*2);ctx.stroke();
    ctx.setLineDash([3,12]);ctx.beginPath();ctx.arc(board.x+board.width/2,board.y+board.height*.34,radius*1.13,0,Math.PI*2);ctx.stroke();ctx.restore();
   }
  }
 }
 // The newest result is the headline; old bursts can finish without text piling up.
 const effect=effects.at(-1);
 if(effect){
  const {event,age,duration}=effect;
  const textDuration=Math.min(duration,event.chain>1?1000:700);
  const opacity=Math.min(1,age/40)*Math.max(0,Math.min(1,(textDuration-age)/160));
  const cx=board.x+board.width/2,cy=board.y+board.height*.34;
  const titleSize=Math.round(Math.max(20,Math.min(38,board.width*.16)));
  const headline=event.chain>1?`${event.combo} COMBO`:event.count===1?'CLEAR!':event.count===2?'DOUBLE!':event.count===3?'TRIPLE!':event.count===4?'QUAD!':`${event.count} LINES!`;
  ctx.save();ctx.globalAlpha=opacity;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=`900 ${titleSize}px ${font}`;
  ctx.fillStyle='#171323';ctx.fillText(headline,cx+2,cy+3);
  ctx.fillStyle=event.chain>1?'#ffe66d':'#ff85b8';ctx.fillText(headline,cx,cy);
  // Multi-line clears and consecutive clears remain distinct, in two short titles.
  if(event.chain>1&&event.count>1){
   ctx.font=`900 ${Math.max(16,Math.round(titleSize*.6))}px ${font}`;
   ctx.fillStyle='#9ce8d1';ctx.fillText(event.count===2?'DOUBLE!':event.count===3?'TRIPLE!':event.count===4?'QUAD!':`${event.count} LINES!`,cx,cy+titleSize);
  }
  if(event.levelAfter>event.levelBefore){ctx.font=`900 16px ${font}`;ctx.fillStyle='#95dcff';ctx.fillText(`LV ${event.levelAfter}`,cx,board.y+board.height*.16);}
  ctx.restore();
 }
 ctx.restore();
}
