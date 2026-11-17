import type { AttackPressure } from './attack-pressure.ts';
import { ATTACK_PRESSURE_MS } from './attack-pressure.ts';
import type { Rect } from './canvas-layout.ts';
import { pixelText } from './pixel-art.ts';
export function renderAttackPressure(ctx:CanvasRenderingContext2D,board:Rect,pressure?:AttackPressure,target?:Rect){
 if(!pressure||pressure.remainingMs===null)return;
 const r=target??{x:board.x+board.width+6,y:board.y,width:44,height:52},width=Math.min(44,r.width),height=r.height,x=r.x+r.width-width,y=r.y;
 const color=pressure.remainingMs<=1000?'#ff5378':'#ffe66d';
 ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();ctx.globalAlpha=.32;ctx.fillStyle='#25152f';ctx.fillRect(x,y,width,height);
 ctx.globalAlpha=.75;ctx.fillStyle=color;ctx.fillRect(x,y,2,height);ctx.fillRect(x,y,width,1);
 ctx.textAlign='center';ctx.textBaseline='top';ctx.font=`900 ${Math.min(28,Math.max(16,height-22))}px "Courier New", monospace`;ctx.globalAlpha=.9;pixelText(ctx,String(Math.max(1,Math.ceil(pressure.remainingMs/1000))),x+width/2,y+1);
 if(height>=36){ctx.font=`900 ${width<36?12:14}px "Courier New", "Malgun Gothic", monospace`;pixelText(ctx,'착지',x+width/2,y+height-21);}
 ctx.globalAlpha=.65;ctx.fillRect(x+4,y+height-4,Math.max(0,Math.round((width-8)*pressure.remainingMs/ATTACK_PRESSURE_MS)),2);ctx.restore();
}
