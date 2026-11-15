import { difficulty, dimensions, ghostY, previewQueue, type GameState, type Shape } from './game-rules.ts';
import { arenaLayout, type Rect, type HitTarget, type ArenaLayout } from './canvas-layout.ts';
import { renderClearEffects, effectShake } from './canvas-effects.ts';
import { partyBackdrop, partyBurst } from './party-art.ts';
import type { ClearEffect } from './game-effects.ts';
import type { RotationMotion, DropMotion } from './piece-motion.ts';
export type CanvasView = {
 state:GameState; bestScore:number; ghost:boolean; mode:'single'|'versus'|'coop';
 playerId:number; playerCount:number; menuIndex:number; effects?:ClearEffect[]; rotation?:RotationMotion|null; drops?:DropMotion[]; reducedMotion?:boolean; time?:number; endAge?:number; selectionPending?:boolean; selectedBlockIndex?:number;
};
const palette:Record<string,string>={mint:'#ffe2a4',purple:'#a17ce0',orange:'#e9af70',blue:'#6e9ee0',pink:'#e88bb2',yellow:'#d8d96d',cyan:'#6dcacb',garbage:'#ec647e'};
const font='system-ui, -apple-system, "Malgun Gothic", sans-serif';
function box(ctx:CanvasRenderingContext2D,r:Rect,fill='#14202c',stroke='#304254',radius=4){
 ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(r.x,r.y,r.width,r.height,radius);ctx.fill();
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size=12,color='#e8edf4',align:CanvasTextAlign='left',weight=400){
 ctx.font=`${weight} ${size}px ${font}`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(value,x,y);
}
function label(ctx:CanvasRenderingContext2D,value:string,x:number,y:number){text(ctx,value,x,y,9,'#c5a9c9','left',600);}
function fitText(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,maxWidth:number,size=10,color='#94a5b8'){
 ctx.font=`${size}px ${font}`;
 const chars=Array.from(value);let line='',offset=0;
 for(const char of chars){if(ctx.measureText(line+char).width>maxWidth&&line){text(ctx,line,x,y+offset,size,color);offset+=size*1.5;line='';}line+=char;}
 if(line)text(ctx,line,x,y+offset,size,color);
}
function block(ctx:CanvasRenderingContext2D,r:Rect,color:string,ghost=false){
 if(ghost){box(ctx,r,'#ffe2a414','#ffe2a4',0);return;}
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
 box(ctx,t,selected?'#ffe2a4':'#49334f',selected?'#fff0cb':'#8d647f',4);
 text(ctx,t.label,t.x+t.width/2,t.y+(t.height-12)/2,12,selected?'#4b2c42':'#ffe9ee','center',500);
 ctx.globalAlpha=1;
}
export function renderArena(ctx:CanvasRenderingContext2D,width:number,height:number,view:CanvasView):ArenaLayout {
 const s=view.state;const selection=view.selectionPending&&s.collection.shapes.length?{count:s.collection.shapes.length,selected:view.selectedBlockIndex??0}:undefined;const l=arenaLayout(width,height,s.status,selection);
 partyBackdrop(ctx,width,height,view.time??0,Boolean(view.reducedMotion));
 label(ctx,view.mode==='single'?'SOLO PARTY':view.mode==='coop'?'CHAOS TOGETHER':'GIFT EXCHANGE',l.compact?14:32,25);
 if(!l.compact)text(ctx,view.mode==='single'?'싱글 플레이':view.mode==='coop'?'협동 플레이':'대전',l.compact?76:110,18,l.compact?17:22);
 if(view.mode!=='single')return renderWaiting(ctx,l,view);
 // A restrained arcade HUD: the playfield and clear feedback carry the visual emphasis.
 const [score,level,combo]=l.stats;const small=l.compact||l.landscape;
 const diff=difficulty(s.lines);
 label(ctx,'S C O R E',score.x+10,score.y+8);
 text(ctx,s.score.toLocaleString(),score.x+10,score.y+26,small?24:38,'#f0f8ff','left',800);
 if(!small)text(ctx,`BEST  ${view.bestScore.toLocaleString()}`,score.x+10,score.y+80,10,'#a58caf');
 label(ctx,'L E V E L',level.x+10,level.y+8);
 text(ctx,String(diff.level).padStart(2,'0'),level.x+10,level.y+24,small?25:36,'#ffe2a4','left',800);
 if(!small)text(ctx,`${diff.maxCells}칸? 이 정도는 괜찮죠!`,level.x+10,level.y+66,10,'#bca0c6');
 ctx.fillStyle='#51405e';ctx.fillRect(level.x+10,level.y+level.height-9,level.width-20,3);
 ctx.fillStyle='#ffe2a4';ctx.shadowColor='#ffe2a4';ctx.shadowBlur=8;ctx.fillRect(level.x+10,level.y+level.height-9,(level.width-20)*diff.progress,3);ctx.shadowBlur=0;
 label(ctx,'C O M B O',combo.x+10,combo.y+8);
 text(ctx,s.combo?`${s.combo}`:'—',combo.x+10,combo.y+24,small?25:36,s.combo?'#ffa9c9':'#725d84','left',800);
 if(!small)text(ctx,s.combo?'분위기, 이어가는 중!':'느긋하게 쌓아보세요',combo.x+10,combo.y+68,10,'#b199bd');
 // Everything inside this bitmap is present in captureStream, including HUD and game menus. The DOM controller is intentionally excluded.
 const b=l.board,cell=b.width/10;const shake=effectShake(view.effects??[],Boolean(view.reducedMotion));ctx.save();ctx.translate(shake.x,shake.y);ctx.shadowColor='#f8a4d333';ctx.shadowBlur=22;box(ctx,{x:b.x-2,y:b.y-2,width:b.width+4,height:b.height+4},'#141320','#b390b1',2);ctx.shadowBlur=0;
 ctx.save();ctx.beginPath();ctx.rect(b.x,b.y,b.width,b.height);ctx.clip();
 const clearing=view.effects?.at(-1);
 const collapse=clearing&&clearing.event.id===s.pieces&&clearing.age<380&&!view.reducedMotion?clearing:undefined;
 const surviving=collapse?Array.from({length:20},(_,y)=>y).filter(y=>!collapse.event.rows.some(row=>row.y===y)):[];
 for(let y=0;y<20;y++)for(let x=0;x<10;x++){
  const r={x:b.x+x*cell+1,y:b.y+y*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)};
  ctx.fillStyle='#242136';ctx.fillRect(r.x,r.y,r.width,r.height);
 }
 for(let y=0;y<20;y++)for(let x=0;x<10;x++)if(s.board[y][x]){
  const oldY=collapse?surviving[y-collapse.event.count]:undefined;
  const progress=collapse?1-(1-Math.max(0,Math.min(1,(collapse.age-150)/230)))**3:1;
  const drawY=oldY===undefined?y:oldY+(y-oldY)*progress;
  block(ctx,{x:b.x+x*cell+1,y:b.y+drawY*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},s.board[y][x]);
 }
 const gy=ghostY(s);
 for(const c of s.active.cells){
  const x=s.active.x+c.x;
  if(view.ghost&&gy+c.y>=0&&!s.board[gy+c.y][x])block(ctx,{x:b.x+x*cell+1,y:b.y+(gy+c.y)*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},'',true);
 }
 const rotation=!view.reducedMotion&&view.rotation?.piece===s.pieces?view.rotation:null;
 const size=dimensions(s.active.cells),cx=s.active.x+size.width/2,cy=s.active.y+size.height/2;
 const ease=rotation?Math.max(0,1-rotation.age/140)**3:0;
 ctx.save();ctx.translate(b.x+(cx+(rotation?.offsetX??0)*ease)*cell,b.y+(cy+(rotation?.offsetY??0)*ease)*cell);ctx.rotate((rotation?.angle??0)*ease);
 for(const c of s.active.cells)block(ctx,{x:(c.x-size.width/2)*cell+1,y:(c.y-size.height/2)*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},s.active.color);
 ctx.restore();
 for(const drop of view.drops??[]){
  const fade=Math.max(0,1-drop.age/460),impact=1-(1-Math.min(1,drop.age/380))**3;
  ctx.save();ctx.globalAlpha=fade;
  for(const c of drop.piece.cells){
   const x=b.x+(drop.piece.x+c.x)*cell,y=b.y+(drop.piece.y+c.y)*cell;
   if(!view.reducedMotion&&drop.distance>0&&drop.age<180){const tail=ctx.createLinearGradient(x,b.y+(drop.fromY+c.y)*cell,x,y+cell);tail.addColorStop(0,'#ffe2a400');tail.addColorStop(1,'#ffe2a488');ctx.fillStyle=tail;ctx.fillRect(x+cell*.15,b.y+(drop.fromY+c.y)*cell,cell*.7,(drop.distance+1)*cell);}
   ctx.fillStyle='#fff3d4';ctx.globalAlpha=fade*Math.max(0,1-drop.age/240)*.75;ctx.fillRect(x+1,y+1,cell-2,cell-2);ctx.globalAlpha=fade;
  }
  const d=dimensions(drop.piece.cells),x=b.x+(drop.piece.x+d.width/2)*cell,y=b.y+(drop.piece.y+d.height)*cell;
  ctx.strokeStyle='#ffe2a4';ctx.lineWidth=Math.max(1,cell*.09)*fade;
  if(!view.reducedMotion){ctx.beginPath();ctx.ellipse(x,y,cell*(d.width/2+impact*2),cell*(.15+impact*.55),0,0,Math.PI*2);ctx.stroke();}
  ctx.restore();
 }
 renderClearEffects(ctx,b,view.effects??[],Boolean(view.reducedMotion));ctx.restore();ctx.restore();
 box(ctx,l.hold,'#2c203b88',s.holdUsed?'#806087':'#6b4f70');label(ctx,'HOLD · C',l.hold.x+8,l.hold.y+9);
 if(s.held){ctx.globalAlpha=s.holdUsed?.5:1;preview(ctx,s.held,{x:l.hold.x+6,y:l.hold.y+28,width:l.hold.width-12,height:Math.max(12,l.hold.height-60)});ctx.globalAlpha=1;}else text(ctx,'＋',l.hold.x+l.hold.width/2,l.hold.y+35,24,'#5d748b','center');
 fitText(ctx,s.holdUsed?'다음 블록에 만나요':s.held?'꺼내볼까요?':'잠깐 맡아둘게요',l.hold.x+7,l.hold.y+l.hold.height-23,l.hold.width-14,8);
 box(ctx,l.next,'#2c203b88','#6b4f70');label(ctx,'NEXT',l.next.x+8,l.next.y+9);
 const row=(l.next.height-26)/3;
 previewQueue(s).forEach((shape,i)=>{ctx.globalAlpha=i===0?1:.55;preview(ctx,shape,{x:l.next.x+6,y:l.next.y+25+i*row,width:l.next.width-12,height:Math.max(8,row-17)});text(ctx,`${shape.garbage?'⚠ ':''}${shape.cells.length}칸`,l.next.x+l.next.width/2,l.next.y+25+(i+1)*row-14,8,'#c0a5ca','center');});ctx.globalAlpha=1;
 if(s.incoming.length)text(ctx,`선물 ${s.incoming.length}개 도착!`,l.next.x+8,l.next.y+l.next.height+16,11,'#ff92a6');
 const runningLayout=s.status==='running'?l:arenaLayout(width,height,'running');
 for(const t of runningLayout.targets)button(ctx,t);
 ctx.strokeStyle='#ffffff12';ctx.beginPath();ctx.moveTo(14,l.footerY);ctx.lineTo(width-14,l.footerY);ctx.stroke();text(ctx,'POLYTRIS · TAKE YOUR TIME',width-16,l.footerY+8,9,'#8197ad','right');
 if(s.status!=='running'){
  ctx.fillStyle='#1c1329ce';ctx.fillRect(0,0,width,height);
  if(s.status==='over'&&!view.reducedMotion)partyBurst(ctx,{x:width*.15,y:height*.04,width:width*.7,height:height*.9},s.pieces+2026,view.endAge??0,4,true);
  box(ctx,l.menu,'#34233f','#ac7f9f',14);
  if(selection){
   label(ctx,'THE MOST RIDICULOUS BLOCK',l.menu.x+22,l.menu.y+18);
   text(ctx,'오늘의 황당한 블록은?',l.menu.x+22,l.menu.y+40,21,'#ffe2a4','left',800);
   text(ctx,`${s.score.toLocaleString()}점 · 최대 ${s.collection.maxCells}칸 중 한 조각을 골라주세요.`,l.menu.x+22,l.menu.y+75,10,'#cfb4d4');
   for(const t of l.targets){
    if(t.command==='pick-shape'){
     const selected=t.selectionIndex===selection.selected;
     box(ctx,t,selected?'#654267':'#291e37',selected?'#ffe2a4':'#775c80',8);
     const shape=s.collection.shapes[t.selectionIndex!];preview(ctx,shape,{x:t.x+7,y:t.y+6,width:t.width-14,height:t.height-22});
     text(ctx,`${shape.cells.length}칸${selected?' · 선택':''}`,t.x+t.width/2,t.y+t.height-13,9,selected?'#ffe2a4':'#b69cbd','center');
    }else button(ctx,t,t.command==='confirm-shape');
   }
   const previous=l.targets.find(t=>t.command==='previous-shapes')!;
   text(ctx,`${selection.selected+1} / ${selection.count} · 방향키로 선택`,l.menu.x+l.menu.width/2,previous.y+8,9,'#bfa3c7','center');
   return l;
  }
  label(ctx,s.status==='over'?'THAT WAS A PARTY!':'TAKE A LITTLE BREAK',l.menu.x+22,l.menu.y+20);text(ctx,s.status==='over'?'이건 좀 황당했죠?':'잠깐, 숨 고르기.',l.menu.x+22,l.menu.y+42,21,'#ffe2a4','left',800);
  if(s.status==='over'){text(ctx,`${s.score.toLocaleString()} 점`,l.menu.x+22,l.menu.y+82,27,'#ffa9c9');text(ctx,`${s.lines}줄 · 가장 신났던 ${s.bestCombo}줄 콤보`,l.menu.x+22,l.menu.y+122,11,'#c6acce');}
  l.targets.forEach((t,i)=>button(ctx,t,i===view.menuIndex));
 }
 return l;
}
function renderWaiting(ctx:CanvasRenderingContext2D,l:ArenaLayout,view:CanvasView):ArenaLayout{
 const cx=l.width/2;label(ctx,`PLAYER ${view.playerId+1} / ${view.playerCount}`,28,64);
 text(ctx,'함께할 자리, 준비 중!',cx,l.height*.3,l.compact?24:34,'#c7ff87','center',700);
 text(ctx,`${view.playerCount}명이면 더 엉뚱해질 거예요.`,cx,l.height*.3+54,15,'#b1c1d2','center');
 text(ctx,'함께하는 파티는 아직 준비 중입니다.',cx,l.height*.3+86,l.compact?11:14,'#8b9fb6','center');
 text(ctx,'지금은 싱글 플레이에서 먼저 즐겨보세요.',cx,l.height*.3+110,l.compact?10:12,'#8b9fb6','center');
 const t:HitTarget={x:cx-100,y:l.height*.3+158,width:200,height:40,command:'exit',label:'메인 메뉴'};button(ctx,t,true);l.targets=[t];return l;
}
