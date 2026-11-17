import { attackTaunt } from './attack-taunts.ts';
import type { AttackEffect } from './attack-effects.ts';
import type { Rect } from './canvas-layout.ts';
import { pixelText } from './pixel-art.ts';
export function attackNoticeLayout(board:Rect){
 const width=Math.max(1,Math.min(252,board.width-8)),height=Math.max(1,Math.min(board.width<180?80:60,board.height-8));
 return {x:Math.round(board.x+(board.width-width)/2),y:Math.round(Math.min(board.y+board.height-height-4,board.y+Math.max(4,Math.min(80,board.height*.18)))),width,height};
}
export function renderAttackNotice(ctx:CanvasRenderingContext2D,board:Rect,effect:AttackEffect|null|undefined,playerId:number,localVersus:boolean,reduced:boolean){
 if(!effect||effect.age>=effect.duration)return;
 const r=attackNoticeLayout(board),narrow=board.width<180,taunt=attackTaunt(effect.id);
 const sender=effect.from===undefined?'상대':localVersus?(effect.from===0?'YOU':'CPU'):`P${effect.from+1}`;
 const receiver=localVersus?(playerId===0?'YOU':'CPU'):`P${playerId+1}`;
 const origin=r.width<100?sender:`${sender} → ${receiver}`;
 ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.width,r.height);ctx.clip();
 ctx.globalAlpha=effect.age>1300?Math.max(0,(effect.duration-effect.age)/300):1;
 ctx.fillStyle='#25152f';ctx.fillRect(r.x,r.y,r.width,r.height);
 ctx.fillStyle='#ff5378';ctx.fillRect(r.x,r.y,r.width,3);ctx.fillRect(r.x,r.y+r.height-3,r.width,3);ctx.fillRect(r.x,r.y,3,r.height);ctx.fillRect(r.x+r.width-3,r.y,3,r.height);
 const title=(value:string,y:number,size:number,color:string)=>{ctx.font=`900 ${size}px "Courier New", "Malgun Gothic", monospace`;ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='top';pixelText(ctx,value,r.x+r.width/2,y);};
 title(origin,r.y+6,14,'#ffa9bd');
 if(r.width<70){title(taunt.short,r.y+30,14,'#ffe66d');}
 else if(narrow){title(taunt.lines[0],r.y+26,18,'#ffe66d');title(taunt.lines[1],r.y+48,18,'#ffe66d');}
 else title(taunt.text,r.y+27,20,'#ffe66d');
 if(!reduced&&effect.age<240){ctx.fillStyle='#ffe66d';ctx.fillRect(r.x+4,r.y+4,4,4);ctx.fillRect(r.x+r.width-8,r.y+4,4,4);}
 ctx.restore();
}
