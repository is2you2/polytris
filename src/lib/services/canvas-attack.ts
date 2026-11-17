import { attackTaunt } from './attack-taunts.ts';
import type { AttackEffect } from './attack-effects.ts';
import type { Rect } from './canvas-layout.ts';
import { pixelText } from './pixel-art.ts';
export function attackNoticeLayout(board:Rect){return {x:board.x+board.width+6,y:board.y,width:160,height:64};}
export function renderAttackNotice(ctx:CanvasRenderingContext2D,board:Rect,effect:AttackEffect|null|undefined,playerId:number,localVersus:boolean,reduced:boolean,target?:Rect){
 if(!effect||effect.age>=effect.duration)return;
 const r=target??attackNoticeLayout(board),taunt=attackTaunt(effect.id),compact=r.width<100;
 const sender=effect.from===undefined?'상대':localVersus?(effect.from===0?'YOU':'CPU'):`P${effect.from+1}`;
 const receiver=localVersus?(playerId===0?'YOU':'CPU'):`P${playerId+1}`;
 const origin=compact?sender:`${sender} → ${receiver}`,fade=effect.age>1300?Math.max(0,(effect.duration-effect.age)/300):1;
 ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.width,r.height);ctx.clip();
 ctx.globalAlpha=fade*.32;ctx.fillStyle='#25152f';ctx.fillRect(r.x,r.y,r.width,r.height);
 ctx.globalAlpha=fade*.65;ctx.fillStyle='#ff5378';ctx.fillRect(r.x,r.y,2,r.height);ctx.fillRect(r.x,r.y,r.width,1);
 const title=(value:string,y:number,desired:number,color:string)=>{
  const units=Array.from(value).reduce((n,c)=>n+(/[^\x00-\x7f]/.test(c)?1:.64),0),size=Math.max(10,Math.min(desired,Math.floor((r.width-8)/Math.max(1,units))));
  ctx.font=`900 ${size}px "Courier New", "Malgun Gothic", monospace`;ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='top';ctx.globalAlpha=fade*.88;pixelText(ctx,value,r.x+r.width/2,y);
 };
 title(origin,r.y+4,r.width<48?12:14,'#ffa9bd');
 if(r.width<48||r.height<56)title(taunt.short.replace('!',''),r.y+23,16,'#ffe66d');
 else if(compact){title(taunt.lines[0],r.y+24,16,'#ffe66d');title(taunt.lines[1],r.y+44,16,'#ffe66d');}
 else title(taunt.text,r.y+27,18,'#ffe66d');
 ctx.restore();
}
