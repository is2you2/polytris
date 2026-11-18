import { tr } from './i18n.ts';
import { pixelText, pixelEllipse } from './pixel-art.ts';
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
export function renderClearEffects(ctx:CanvasRenderingContext2D,board:Rect,effects:ClearEffect[],reduced:boolean,notice?:Rect|null,columns=10){
 const cell=board.width/columns;
 ctx.save();
 for(const effect of effects){
  const {event,age}=effect;
  // Preserve the cleared rows briefly so the removal reads before the stack settles.
  if(age<300){
   ctx.save();
   for(const row of event.rows){
    const y=board.y+row.y*cell;
    const remaining=reduced?1:Math.max(0,1-Math.max(0,age-100)/200);
    for(let x=0;x<columns;x++){
     ctx.globalAlpha=Math.max(0,1-age/300);
     ctx.fillStyle=age<100?'#fff4dc':x%2?'#ffa4c5':'#ffe2a4';
     const inset=Math.round((1-remaining)*cell/2);
     ctx.fillRect(board.x+x*cell+inset,y+inset,Math.max(0,cell-inset*2),Math.max(0,cell-inset*2));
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
    ctx.fillStyle=`rgba(255,236,203,${burst*.85})`;ctx.fillRect(board.x,Math.round(y+cell*.45),board.width,Math.max(1,Math.round(cell*.1*burst)));
   }
   ctx.restore();
  }
  if(!reduced){
   partyBurst(ctx,board,event.id,age,Math.min(4,event.count+Math.floor(event.chain/2)));
   if(event.count>1||event.chain>1){
    const progress=Math.min(1,age/650),radius=board.width*.58*progress;
    ctx.save();ctx.globalAlpha=Math.max(0,1-progress)*.55;ctx.fillStyle=partyColors[event.count%partyColors.length];
    pixelEllipse(ctx,board.x+board.width/2,board.y+board.height*.34,radius,radius);ctx.restore();
   }
  }
 }
 ctx.restore();
 if(notice!==null)renderClearNotice(ctx,notice??{x:board.x+6,y:board.y+Math.round(board.height*.12),width:board.width-12,height:68},effects,reduced);
}
/** The feedback panel sits above the stack and fades when it overlaps the landing cells. */
export function renderClearNotice(ctx:CanvasRenderingContext2D,rect:Rect,effects:ClearEffect[],reduced:boolean,visibility=1,currentLevel=Infinity){
 const effect=effects.at(-1);if(!effect)return;
 const {event,age,duration}=effect,textDuration=Math.min(duration,event.chain>1?1000:700);
 const opacity=Math.min(1,age/40)*Math.max(0,Math.min(1,(textDuration-age)/160));if(!opacity)return;
 const compact=rect.width<88,inner=Math.max(1,rect.width-8);
 const headline=event.chain>1?(compact?String(event.combo):`${event.combo} COMBO`):compact?`${event.count}줄`:event.count===1?'CLEAR!':event.count===2?'DOUBLE!':event.count===3?'TRIPLE!':event.count===4?'QUAD!':`${event.count} LINES!`;
 ctx.save();ctx.beginPath();ctx.rect(rect.x,rect.y,rect.width,rect.height);ctx.clip();
 ctx.globalAlpha=opacity*visibility;ctx.fillStyle=event.chain>1?'#ffe66d':'#ff85b8';
 ctx.textAlign='center';ctx.textBaseline='top';
 const units=Array.from(headline).reduce((n,c)=>n+(/[^\x00-\x7f]/.test(c)?1:.64),0);
 const size=Math.max(12,Math.min(compact?24:22,Math.floor(inner/Math.max(1,units)),Math.floor(rect.height*.48)));
 ctx.font=`900 ${size}px ${font}`;ctx.globalAlpha=opacity*visibility;pixelText(ctx,tr(headline),rect.x+rect.width/2,rect.y+4);
 let y=rect.y+size+8;
 if(event.chain>1){ctx.font=`900 ${rect.width<48?12:14}px ${font}`;ctx.fillStyle='#ffe66d';pixelText(ctx,tr(compact?'콤보':event.count>1?(event.count===2?'DOUBLE!':event.count===3?'TRIPLE!':event.count===4?'QUAD!':`${event.count} LINES!`):''),rect.x+rect.width/2,y);y+=16;}
 if(event.levelAfter>event.levelBefore&&event.levelAfter<=currentLevel&&y+14<rect.y+rect.height){ctx.font='900 12px '+font;ctx.fillStyle='#95dcff';pixelText(ctx,`LV ${event.levelAfter}`,rect.x+rect.width/2,y);}
 ctx.restore();
}
