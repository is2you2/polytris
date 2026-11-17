import type { Rect } from './canvas-layout.ts';
import { pixelText } from './pixel-art.ts';
export const CHAT_OVERLAY_MS=6000;
export type ChatOverlayMessage={from:number;text:string;age:number};
export function wrapChatText(text:string,width:number,size:number,maxLines=3){
 const lines:string[]=[];let line='',used=0;
 for(const char of Array.from(text.replace(/\s+/g,' ')).slice(0,180)){
  const advance=size*(/[^\x00-\x7f]/.test(char)?1:.64);
  if(line&&used+advance>width){lines.push(line);line='';used=0;if(lines.length===maxLines)return lines.map((value,i)=>i===maxLines-1?value.slice(0,-1)+'…':value);}
  line+=char;used+=advance;
 }
 if(line)lines.push(line);return lines;
}
/** All viewers see the same temporary, translucent log inside their own streamed board. */
export function renderChatOverlay(ctx:CanvasRenderingContext2D,board:Rect,messages:ChatOverlayMessage[]){
 const size=board.width<150?12:14,lineHeight=size+5,padding=6,width=board.width-12;
 const cards=messages.filter(m=>m.age>=0&&m.age<CHAT_OVERLAY_MS).slice(-3).map(message=>({message,lines:wrapChatText(`P${message.from+1}  ${message.text}`,Math.max(1,width-padding*2),size)}));
 let y=board.y+board.height-8;
 ctx.save();ctx.beginPath();ctx.rect(board.x,board.y,board.width,board.height);ctx.clip();
 for(const {message,lines} of [...cards].reverse()){
  const height=lines.length*lineHeight+padding*2;y-=height;
  const fade=Math.min(1,message.age/100,Math.max(0,(CHAT_OVERLAY_MS-message.age)/1000));
  ctx.globalAlpha=fade*.24;ctx.fillStyle='#191329';ctx.fillRect(board.x+6,y,width,height);
  ctx.globalAlpha=fade*.72;ctx.fillStyle='#fff3cf';ctx.font=`700 ${size}px "Courier New", "Malgun Gothic", monospace`;ctx.textAlign='left';ctx.textBaseline='top';
  lines.forEach((line,i)=>pixelText(ctx,line,board.x+6+padding,y+padding+i*lineHeight));y-=4;
 }
 ctx.restore();
}
