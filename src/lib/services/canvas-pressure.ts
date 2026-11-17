import type { AttackPressure } from './attack-pressure.ts';
import { ATTACK_PRESSURE_MS } from './attack-pressure.ts';
import type { Rect } from './canvas-layout.ts';
import { pixelText } from './pixel-art.ts';
export function renderAttackPressure(ctx:CanvasRenderingContext2D,board:Rect,pressure?:AttackPressure){
 if(!pressure||pressure.remainingMs===null)return;
 const width=Math.min(44,board.width-4),height=52,x=Math.round(board.x+board.width-width-4),y=board.y+6;
 const color=pressure.remainingMs<=1000?'#ff5378':'#ffe66d';
 ctx.save();ctx.fillStyle='#25152f';ctx.fillRect(x,y,width,height);ctx.fillStyle=color;ctx.fillRect(x,y,width,2);ctx.fillRect(x,y+height-2,width,2);ctx.fillRect(x,y,2,height);ctx.fillRect(x+width-2,y,2,height);
 ctx.textAlign='center';ctx.textBaseline='top';ctx.font='900 28px "Courier New", monospace';pixelText(ctx,String(Math.max(1,Math.ceil(pressure.remainingMs/1000))),x+width/2,y+2);
 ctx.font='900 14px "Courier New", "Malgun Gothic", monospace';pixelText(ctx,'착지',x+width/2,y+31);
 ctx.fillRect(x+4,y+height-6,Math.max(0,Math.round((width-8)*pressure.remainingMs/ATTACK_PRESSURE_MS)),2);ctx.restore();
}
