import { difficulty, dimensions, ghostY, previewQueue, type GameState, type Shape } from './game-rules.ts';
import { arenaLayout, type Rect, type HitTarget, type ArenaLayout } from './canvas-layout.ts';
import { renderClearEffects, effectShake } from './canvas-effects.ts';
import type { ClearEffect } from './game-effects.ts';
export type CanvasView = {
 state:GameState; bestScore:number; ghost:boolean; mode:'single'|'versus'|'coop';
 playerId:number; playerCount:number; menuIndex:number; effects?:ClearEffect[]; reducedMotion?:boolean;
};
const palette:Record<string,string>={mint:'#b8ef80',purple:'#a17ce0',orange:'#e9af70',blue:'#6e9ee0',pink:'#e88bb2',yellow:'#d8d96d',cyan:'#6dcacb',garbage:'#ec647e'};
const font='system-ui, -apple-system, "Malgun Gothic", sans-serif';
function box(ctx:CanvasRenderingContext2D,r:Rect,fill='#14202c',stroke='#304254',radius=4){
 ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(r.x,r.y,r.width,r.height,radius);ctx.fill();
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size=12,color='#e8edf4',align:CanvasTextAlign='left',weight=400){
 ctx.font=`${weight} ${size}px ${font}`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(value,x,y);
}
function label(ctx:CanvasRenderingContext2D,value:string,x:number,y:number){text(ctx,value,x,y,9,'#8d9eb3','left',600);}
function fitText(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,maxWidth:number,size=10,color='#94a5b8'){
 ctx.font=`${size}px ${font}`;
 const chars=Array.from(value);let line='',offset=0;
 for(const char of chars){if(ctx.measureText(line+char).width>maxWidth&&line){text(ctx,line,x,y+offset,size,color);offset+=size*1.5;line='';}line+=char;}
 if(line)text(ctx,line,x,y+offset,size,color);
}
function block(ctx:CanvasRenderingContext2D,r:Rect,color:string,ghost=false){
 if(ghost){box(ctx,r,'#1b2b2080','#8eb761',0);return;}
 const fill=palette[color];if(!fill)return;
 ctx.fillStyle=fill;ctx.fillRect(r.x,r.y,r.width,r.height);
 ctx.fillStyle='#ffffff48';ctx.fillRect(r.x,r.y,r.width,Math.max(1,r.height*.09));ctx.fillRect(r.x,r.y,Math.max(1,r.width*.08),r.height);
 ctx.fillStyle='#00000020';ctx.fillRect(r.x,r.y+r.height*.86,r.width,r.height*.14);
}
function preview(ctx:CanvasRenderingContext2D,shape:Shape,r:Rect){
 const size=dimensions(shape.cells);const cell=Math.min(18,r.width/size.width,r.height/size.height);
 const x=r.x+(r.width-cell*size.width)/2,y=r.y+(r.height-cell*size.height)/2;
 for(const c of shape.cells)block(ctx,{x:x+c.x*cell+1,y:y+c.y*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},shape.color);
}
function button(ctx:CanvasRenderingContext2D,t:HitTarget,selected=false){
 ctx.globalAlpha = t.disabled ? .35 : 1;
 box(ctx,t,selected?'#b8ef80':'#203247',selected?'#d9ffb1':'#52667d',4);
 text(ctx,t.label,t.x+t.width/2,t.y+(t.height-12)/2,12,selected?'#172616':'#d4dfeb','center',500);
 ctx.globalAlpha=1;
}
export function renderArena(ctx:CanvasRenderingContext2D,width:number,height:number,view:CanvasView):ArenaLayout {
 const s=view.state;const l=arenaLayout(width,height,s.status);
 const g=ctx.createRadialGradient(width*.72,height*.3,0,width*.72,height*.3,Math.max(width,height));g.addColorStop(0,'#142533');g.addColorStop(1,'#090e16');ctx.fillStyle=g;ctx.fillRect(0,0,width,height);
 label(ctx,view.mode==='single'?'S O L O':view.mode==='coop'?'C O - O P':'V E R S U S',l.compact?14:32,25);
 if(!l.compact)text(ctx,view.mode==='single'?'싱글 플레이':view.mode==='coop'?'협동 플레이':'대전',l.compact?76:110,18,l.compact?17:22);
 if(view.mode!=='single')return renderWaiting(ctx,l,view);
 // A restrained arcade HUD: the playfield and clear feedback carry the visual emphasis.
 const [score,level,combo]=l.stats;const small=l.compact||l.landscape;
 const diff=difficulty(s.lines);
 label(ctx,'S C O R E',score.x+10,score.y+8);
 text(ctx,s.score.toLocaleString(),score.x+10,score.y+26,small?24:38,'#f0f8ff','left',800);
 if(!small)text(ctx,`BEST  ${view.bestScore.toLocaleString()}`,score.x+10,score.y+80,10,'#6f849c');
 label(ctx,'L E V E L',level.x+10,level.y+8);
 text(ctx,String(diff.level).padStart(2,'0'),level.x+10,level.y+24,small?25:36,'#b8ef80','left',800);
 if(!small)text(ctx,`${diff.maxCells}칸의 새로운 가능성`,level.x+10,level.y+66,10,'#90aa94');
 ctx.fillStyle='#293d47';ctx.fillRect(level.x+10,level.y+level.height-9,level.width-20,3);
 ctx.fillStyle='#b8ef80';ctx.shadowColor='#b8ef80';ctx.shadowBlur=8;ctx.fillRect(level.x+10,level.y+level.height-9,(level.width-20)*diff.progress,3);ctx.shadowBlur=0;
 label(ctx,'C O M B O',combo.x+10,combo.y+8);
 text(ctx,s.combo?`${s.combo}`:'—',combo.x+10,combo.y+24,small?25:36,s.combo?'#ffd38c':'#4c627a','left',800);
 if(!small)text(ctx,s.combo?'연속으로 지운 줄':'다음 콤보를 이어보세요',combo.x+10,combo.y+68,10,'#8899ae');
 // Everything inside this bitmap is present in captureStream, including HUD and game menus. The DOM controller is intentionally excluded.
 const b=l.board,cell=b.width/10;const shake=effectShake(view.effects??[],Boolean(view.reducedMotion));ctx.save();ctx.translate(shake.x,shake.y);ctx.shadowColor='#77d9b522';ctx.shadowBlur=22;box(ctx,{x:b.x-2,y:b.y-2,width:b.width+4,height:b.height+4},'#070e17','#4c6876',2);ctx.shadowBlur=0;
 for(let y=0;y<20;y++)for(let x=0;x<10;x++){
  const r={x:b.x+x*cell+1,y:b.y+y*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)};
  ctx.fillStyle='#14202d';ctx.fillRect(r.x,r.y,r.width,r.height);if(s.board[y][x])block(ctx,r,s.board[y][x]);
 }
 const gy=ghostY(s);
 for(const c of s.active.cells){
  const x=s.active.x+c.x;
  if(view.ghost&&gy+c.y>=0&&!s.board[gy+c.y][x])block(ctx,{x:b.x+x*cell+1,y:b.y+(gy+c.y)*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},'',true);
  if(s.active.y+c.y>=0)block(ctx,{x:b.x+x*cell+1,y:b.y+(s.active.y+c.y)*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},s.active.color);
 }
 renderClearEffects(ctx,b,view.effects??[],Boolean(view.reducedMotion));ctx.restore();
 box(ctx,l.hold,'#101b2480',s.holdUsed?'#574567':'#334352');label(ctx,'HOLD · C',l.hold.x+8,l.hold.y+9);
 if(s.held){ctx.globalAlpha=s.holdUsed?.5:1;preview(ctx,s.held,{x:l.hold.x+6,y:l.hold.y+28,width:l.hold.width-12,height:Math.max(12,l.hold.height-60)});ctx.globalAlpha=1;}else text(ctx,'＋',l.hold.x+l.hold.width/2,l.hold.y+35,24,'#5d748b','center');
 fitText(ctx,s.holdUsed?'배치 후 사용 가능':s.held?'교환 가능':'한 블록 보관',l.hold.x+7,l.hold.y+l.hold.height-23,l.hold.width-14,8);
 box(ctx,l.next,'#101b2480','#334352');label(ctx,'NEXT',l.next.x+8,l.next.y+9);
 const row=(l.next.height-26)/3;
 previewQueue(s).forEach((shape,i)=>{ctx.globalAlpha=i===0?1:.55;preview(ctx,shape,{x:l.next.x+6,y:l.next.y+25+i*row,width:l.next.width-12,height:Math.max(8,row-17)});text(ctx,`${shape.garbage?'⚠ ':''}${shape.cells.length}칸`,l.next.x+l.next.width/2,l.next.y+25+(i+1)*row-14,8,'#97a9bd','center');});ctx.globalAlpha=1;
 if(s.incoming.length)text(ctx,`⚠ 난입 ${s.incoming.length}`,l.next.x+8,l.next.y+l.next.height+16,11,'#ff92a6');
 const runningLayout=s.status==='running'?l:arenaLayout(width,height,'running');
 for(const t of runningLayout.targets)button(ctx,t);
 ctx.strokeStyle='#ffffff12';ctx.beginPath();ctx.moveTo(14,l.footerY);ctx.lineTo(width-14,l.footerY);ctx.stroke();text(ctx,'POLYTRIS · 0.0.1',width-16,l.footerY+8,9,'#8197ad','right');
 if(s.status!=='running'){
  ctx.fillStyle='#070c15d9';ctx.fillRect(0,0,width,height);box(ctx,l.menu,'#152333','#4a6075',8);
  label(ctx,s.status==='over'?'GAME OVER':'PAUSED',l.menu.x+22,l.menu.y+20);text(ctx,s.status==='over'?'다시, 한 칸 너머로':'잠시 쉬어가기',l.menu.x+22,l.menu.y+42,21);
  if(s.status==='over'){text(ctx,`${s.score.toLocaleString()} 점`,l.menu.x+22,l.menu.y+82,27,'#b8ef80');text(ctx,`${s.lines}줄 제거 · 최대 ${s.bestCombo} 콤보`,l.menu.x+22,l.menu.y+122,11,'#9aacc0');}
  l.targets.forEach((t,i)=>button(ctx,t,i===view.menuIndex));
 }
 return l;
}
function renderWaiting(ctx:CanvasRenderingContext2D,l:ArenaLayout,view:CanvasView):ArenaLayout{
 const cx=l.width/2;label(ctx,`PLAYER ${view.playerId+1} / ${view.playerCount}`,28,64);
 text(ctx,'리모트 플레이 준비',cx,l.height*.3,l.compact?24:34,'#c7ff87','center',700);
 text(ctx,`${view.playerCount}인 · 호스트에서 게임 실행`,cx,l.height*.3+54,15,'#b1c1d2','center');
 text(ctx,'시그널 서버와 멀티플레이 규칙은 연결 예정입니다.',cx,l.height*.3+86,l.compact?11:14,'#8b9fb6','center');
 text(ctx,'현재 화면은 플레이어별 Canvas 구성 확인용입니다.',cx,l.height*.3+110,l.compact?10:12,'#8b9fb6','center');
 const t:HitTarget={x:cx-100,y:l.height*.3+158,width:200,height:40,command:'exit',label:'메인 메뉴'};button(ctx,t,true);l.targets=[t];return l;
}
