import { pixelText } from './pixel-art.ts';
import { partyBackdrop } from './party-art.ts';
import { tr } from './i18n.ts';
export type LobbyView={playerId:number;mode:'versus'|'coop';connected:number;capacity:number};
/** A clean stream before the match: no unstarted board, result menu or host DOM. */
export function renderLobby(ctx:CanvasRenderingContext2D,width:number,height:number,lobby:LobbyView){
 partyBackdrop(ctx,width,height);
 const cx=Math.floor(width/2),cy=Math.floor(height/2),size=Math.max(16,Math.min(32,Math.floor(width/13)));
 const line=(value:string,y:number,fontSize:number,color:string)=>{ctx.font=`700 ${fontSize}px "Courier New",monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;pixelText(ctx,value,cx,Math.round(y));};
 line('POLYTRIS',cy-size*2,size,'#ffe66d');
 line(`${lobby.mode==='coop'?'CO-OP':'VS'} · P${lobby.playerId+1}`,cy,size*.7,'#a0f5bc');
 line(tr('호스트 시작 대기'),cy+size*1.5,Math.max(12,Math.floor(size*.55)),'#fff0d4');
 line(`${lobby.connected} / ${lobby.capacity}`,cy+size*2.7,Math.max(12,Math.floor(size*.55)),'#bca6c7');
}
