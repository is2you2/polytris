import {projectCoopCamera} from './coop-camera.ts';
import {playerTint} from './multiplayer-limits.ts';
import { renderLobby,type LobbyView } from './canvas-lobby.ts';
import { tr } from './i18n.ts';
import { arenaRasterCache, boardRasterId } from './raster-cache.ts';
import { notificationSlots, notificationOpacity } from './notification-layout.ts';
import { renderAttackPressure } from './canvas-pressure.ts';
import type { AttackPressure } from './attack-pressure.ts';
import { renderAttackNotice } from './canvas-attack.ts';
import type { AttackEffect } from './attack-effects.ts';
import { pixelText, pixelPolygon, pixelEllipse } from './pixel-art.ts';
import { gameDifficulty, dimensions, ghostY, previewQueue, type GameState, type Shape,type Piece } from './game-rules.ts';
import { arenaLayout, opponentPreviewRects, coopPreviewPanels, type Rect, type HitTarget, type ArenaLayout } from './canvas-layout.ts';
import { renderChatOverlay, type ChatOverlayMessage } from './canvas-chat.ts';
import { renderClearEffects, renderClearNotice, effectShake } from './canvas-effects.ts';
import { partyBackdrop, partyBurst } from './party-art.ts';
import type { ClearEffect } from './game-effects.ts';
import { dropFootprint, type RotationMotion, type DropMotion } from './piece-motion.ts';
export type CanvasView = {
 lobby?:LobbyView;
 localCoopPlayers?:number[];teamNames?:string[];cameraPlayerId?:number;camera?:{offset:number;columns:number;total:number;playerId:number};
 coopPlayers?:{playerId:number;state:GameState;waiting:boolean;ghostY:number;rotation?:RotationMotion|null}[];
 menuProgress?:number;eliminated?:boolean;menuBlocked?:boolean;humanPlayers?:boolean;
 opponents?:{playerId:number;name?:string;state:GameState;activePieces?:Piece[];result?:CanvasView['result']}[];chat?:ChatOverlayMessage[];
 state:GameState; bestScore:number; ghost:boolean; mode:'single'|'versus'|'coop';
 spectator?:boolean;duelPanel?:boolean;heading?:string;localVersus?:boolean;result?:'WIN'|'LOSE'|'DRAW'|null;opponent?:CanvasView;miniOpponent?:GameState;
 pressure?:AttackPressure;attack?:AttackEffect|null;playerId:number; playerCount:number; menuIndex:number; effects?:ClearEffect[]; rotation?:RotationMotion|null; drops?:DropMotion[]; reducedMotion?:boolean; time?:number; endAge?:number; selectionPending?:boolean; selectedBlockIndex?:number;
};
const palette:Record<string,string>={mint:'#a0f5bc',purple:'#b494ff',orange:'#ffab66',blue:'#78b9ff',pink:'#ff85b8',yellow:'#ffe66d',cyan:'#68e0df',garbage:'#ff5378'};
const font='"Courier New", "Malgun Gothic", monospace';
function box(ctx:CanvasRenderingContext2D,r:Rect,fill='#14202c',stroke='#304254',radius=4){
 const x=Math.round(r.x),y=Math.round(r.y),w=Math.round(r.width),h=Math.round(r.height);
 ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);
 if(stroke){ctx.fillStyle=stroke;ctx.fillRect(x,y,w,1);ctx.fillRect(x,y+h-1,w,1);ctx.fillRect(x,y,1,h);ctx.fillRect(x+w-1,y,1,h);}
}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size=12,color='#e8edf4',align:CanvasTextAlign='left',weight=400){
 value=tr(value);
 ctx.font=`${weight} ${Math.max(10,size)}px ${font}`;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='top';pixelText(ctx,value,x,y);
}
function label(ctx:CanvasRenderingContext2D,value:string,x:number,y:number){text(ctx,value,x,y,14,'#c5a9c9','left',600);}
const coopPlayerColors=['#78b9ff','#ff85b8','#a0f5bc','#ffe66d'];
function coopPlayerColor(id:number){return playerTint(id);}
function block(ctx:CanvasRenderingContext2D,r:Rect,color:string,ghost=false,rotation?:{x:number;y:number;angle:number}){
 if(ghost){const tint=color||'#ffe2a4';box(ctx,r,tint+'14',tint,0);return;}
 const fill=palette[color];if(!fill)return;
 function paint(x:number,y:number,width:number,height:number,color:string){
  ctx.fillStyle=color;
  if(!rotation?.angle){ctx.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(width)),Math.max(1,Math.round(height)));return;}
  const {x:cx,y:cy,angle}=rotation,c=Math.cos(angle),s=Math.sin(angle);
  pixelPolygon(ctx,[{x,y},{x:x+width,y},{x:x+width,y:y+height},{x,y:y+height}].map(p=>({x:cx+(p.x-cx)*c-(p.y-cy)*s,y:cy+(p.x-cx)*s+(p.y-cy)*c})));
 }
 paint(r.x,r.y,r.width,r.height,fill);
 paint(r.x,r.y,r.width,Math.max(1,Math.round(r.height*.09)),'#ffffff48');
 paint(r.x,r.y,Math.max(1,Math.round(r.width*.08)),r.height,'#ffffff48');
 const bevel=Math.max(1,Math.round(r.height*.14));paint(r.x,r.y+r.height-bevel,r.width,bevel,'#00000020');
}
function preview(ctx:CanvasRenderingContext2D,shape:Shape,r:Rect){
 ctx.save();ctx.beginPath();ctx.rect(Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height));ctx.clip();
 const size=dimensions(shape.cells);const cell=Math.max(1,Math.floor(Math.min(24,r.width/size.width,r.height/size.height)));
 const x=r.x+(r.width-cell*size.width)/2,y=r.y+(r.height-cell*size.height)/2;
 for(const c of shape.cells)block(ctx,{x:x+c.x*cell+1,y:y+c.y*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},shape.color);
 ctx.restore();
}
function button(ctx:CanvasRenderingContext2D,t:HitTarget,selected=false){
 ctx.globalAlpha = t.disabled ? .35 : 1;
 box(ctx,t,selected?'#ffe2a4':'#49334f',selected?'#fff0cb':'#8d647f',4);
 ctx.font=`500 16px ${font}`;ctx.fillStyle=selected?'#4b2c42':'#ffe9ee';ctx.textAlign='center';ctx.textBaseline='middle';
 const title=tr(t.label),measured=ctx.measureText(title)?.width??0;
 if(measured>t.width-12)ctx.font=`500 ${Math.max(8,Math.floor(16*(t.width-12)/measured))}px ${font}`;
 pixelText(ctx,title,t.x+t.width/2,t.y+t.height/2);
 ctx.globalAlpha=1;
}
export function renderArena(ctx:CanvasRenderingContext2D,width:number,height:number,view:CanvasView):ArenaLayout {
 view=projectCoopCamera(view,width,height);
 ctx.save();ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
 try{
  if(view.lobby){const layout=arenaLayout(width,height,'running',undefined,false,false,view.state.board.length,undefined,view.state.board[0].length);layout.targets=[];renderLobby(ctx,width,height,view.lobby);return layout;}
  // Low-resolution stream tests still need complete, reachable result/hold-selection menus.
  const scale=view.state.status==='running'?1:Math.min(1,width/280,height/270);
  if(scale===1)return renderArenaContent(ctx,width,height,view);
  ctx.imageSmoothingEnabled=false;ctx.scale(scale,scale);
  const layout=renderArenaContent(ctx,width/scale,height/scale,view);
  const rects=new Set([layout.board,...layout.stats,layout.hold,layout.next,layout.menu,layout.sidebar,layout.heading,layout.notifications,...layout.targets,...layout.opponents,...(layout.opponent?[layout.opponent]:[])]);
  for(const rect of rects){rect.x*=scale;rect.y*=scale;rect.width*=scale;rect.height*=scale;}
  layout.width=width;layout.height=height;layout.footerY*=scale;
  return layout;
 }finally{ctx.restore();}
}
function renderArenaContent(ctx:CanvasRenderingContext2D,width:number,height:number,view:CanvasView):ArenaLayout {
 if(view.opponent)return renderDuel(ctx,width,height,view);
 const s=view.state;const opponents=view.opponents?.slice(0,3)??[];const selection=view.selectionPending&&s.collection.shapes.length?{count:s.collection.shapes.length,selected:view.selectedBlockIndex??0}:undefined;const l=arenaLayout(width,height,s.status,selection,view.duelPanel,Boolean(view.miniOpponent)||opponents.length>0,s.board.length,view.miniOpponent?.board.length??opponents[0]?.state.board.length,s.board[0].length);
 if(opponents.length){l.opponents=opponentPreviewRects(l,opponents.length,s.board.length).map((rect,i)=>{if(!opponents[i].activePieces)return rect;const other=opponents[i].state,cell=Math.max(.01,Math.min((rect.width-2)/other.board[0].length,(rect.height-2)/other.board.length)),w=cell*other.board[0].length+2;return {...rect,x:Math.round(rect.x+(rect.width-w)/2),width:w,height:cell*other.board.length+2};});l.opponent=l.opponents[0]??null;}
 if(!arenaRasterCache.draw(ctx,'backdrop',width,height,c=>partyBackdrop(c,width,height)))partyBackdrop(ctx,width,height);
 const sender=s.active.attackFrom===undefined?tr('상대'):view.teamNames?.[s.active.attackFrom]??(view.localVersus&&!view.humanPlayers?(s.active.attackFrom===0?'YOU':'CPU'):`P${s.active.attackFrom+1}`);
 text(ctx,s.active.garbage?(l.sidebar.width<64?`${sender}!`:`${sender} 공격`):view.heading?(l.sidebar.width<104?view.heading.split(' · ')[0]:view.heading):(view.mode==='single'?(l.sidebar.width<40?'1P':l.sidebar.width<76?'SOLO':'싱글플레이'):view.mode==='coop'?'CO-OP':'VS'),l.heading.x,l.heading.y,14,s.active.garbage?'#ff92a6':'#c5a9c9','left',600);
 if(view.mode!=='single'&&!view.localVersus&&!view.spectator)return renderWaiting(ctx,l,view);
 // A restrained arcade HUD: the playfield and clear feedback carry the visual emphasis.
 const [score,level,combo]=l.stats, tight=score.height<32,thin=score.width<58,inline=score.height<26;
 const diff=gameDifficulty(s),labelY=tight?0:l.dense?2:8,valueY=inline?0:tight?12:l.dense?16:26,valueSize=tight?16:l.dense?20:28,valueX=inline&&!thin?22:4;
 const shownScore=s.score>=1_000_000?`${Math.floor(s.score/1_000_000)}M`:s.score>=(thin?1000:10000)?`${Math.floor(s.score/1000)}K`:s.score.toLocaleString();
 if(!inline||!thin)label(ctx,inline||thin?'S':'SCORE',score.x+6,score.y+labelY);
 text(ctx,shownScore,score.x+valueX,score.y+valueY,Math.min(valueSize,Math.floor((score.width-valueX-6)/(shownScore.length*.64))),'#f0f8ff','left',800);
 if(!inline||!thin)label(ctx,inline||thin?'L':'LEVEL',level.x+6,level.y+labelY);
 text(ctx,String(diff.level).padStart(2,'0'),level.x+valueX,level.y+valueY,Math.min(valueSize,Math.floor((level.width-valueX-4)/1.28)),'#ffe2a4','left',800);
 if(!tight){ctx.fillStyle='#51405e';ctx.fillRect(level.x+6,level.y+level.height-3,level.width-12,2);ctx.fillStyle='#ffe2a4';ctx.fillRect(level.x+6,level.y+level.height-3,Math.round((level.width-12)*diff.progress),2);}
 if(!inline||!thin)label(ctx,inline||thin?'C':'COMBO',combo.x+6,combo.y+labelY);
 text(ctx,s.combo?`${s.combo}`:'—',combo.x+valueX,combo.y+valueY,Math.min(valueSize,Math.floor((combo.width-valueX-4)/(String(s.combo||'—').length*.64))),s.combo?'#ffa9c9':'#725d84','left',800);
 // Everything inside this bitmap is present in captureStream, including HUD and game menus. The DOM controller is intentionally excluded.
 const b=l.board,cell=b.width/s.board[0].length;const shake=effectShake(view.effects??[],Boolean(view.reducedMotion));ctx.save();ctx.translate(Math.round(shake.x),Math.round(shake.y));ctx.shadowColor='#f8a4d333';ctx.shadowBlur=0;box(ctx,{x:b.x-2,y:b.y-2,width:b.width+4,height:b.height+4},'#141320',s.active.garbage?'#ff5378':'#b390b1',2);ctx.shadowBlur=0;
 ctx.save();ctx.beginPath();ctx.rect(b.x,b.y,b.width,b.height);ctx.clip();
 const clearing=view.effects?.at(-1);
 const collapse=clearing&&(view.coopPlayers||clearing.event.id===s.pieces)&&clearing.age<380&&!view.reducedMotion?clearing:undefined;
 const surviving=collapse?Array.from({length:s.board.length},(_,y)=>y).filter(y=>!collapse.event.rows.some(row=>row.y===y)):[];
 const paintGrid=(c:CanvasRenderingContext2D,x0=0,y0=0)=>{
  c.fillStyle='#242136';for(let y=0;y<s.board.length;y++)for(let x=0;x<s.board[0].length;x++)c.fillRect(x0+x*cell+1,y0+y*cell+1,Math.max(1,cell-2),Math.max(1,cell-2));
 };
 if(!arenaRasterCache.draw(ctx,`grid:${s.board.length}:${s.board[0].length}`,b.width,b.height,c=>paintGrid(c),b.x,b.y))paintGrid(ctx,b.x,b.y);
 for(let y=0;y<s.board.length;y++)for(let x=0;x<s.board[0].length;x++)if(s.board[y][x]){
  const oldY=collapse?surviving[y-collapse.event.count]:undefined;
  const progress=collapse?1-(1-Math.max(0,Math.min(1,(collapse.age-150)/230)))**3:1;
  const drawY=oldY===undefined?y:oldY+(y-oldY)*progress;
  block(ctx,{x:b.x+x*cell+1,y:Math.round(b.y+drawY*cell)+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},s.board[y][x]);
 }
 const live=view.coopPlayers??[{playerId:view.playerId,state:s,waiting:false,ghostY:ghostY(s),rotation:view.rotation}];
 for(const player of live){
  if(player.waiting)continue;
  const active=player.state.active,gy=player.ghostY;
  ctx.globalAlpha=Boolean(view.coopPlayers)&&player.playerId!==view.playerId&&!view.localCoopPlayers?.includes(player.playerId)? .5:1;
  for(const c of active.cells){const x=active.x+c.x,y=gy+c.y;if(view.ghost&&y>=0&&y<s.board.length&&!s.board[y][x])block(ctx,{x:b.x+x*cell+1,y:b.y+y*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},view.coopPlayers?coopPlayerColor(player.playerId):'',true);}
  ctx.globalAlpha=1;
  const rotation=!view.reducedMotion&&player.rotation?.piece===player.state.pieces?player.rotation:null;
  const size=dimensions(active.cells),cx=active.x+size.width/2,cy=active.y+size.height/2,ease=rotation?Math.max(0,1-rotation.age/140)**3:0;
  const center={x:b.x+(cx+(rotation?.offsetX??0)*ease)*cell,y:b.y+(cy+(rotation?.offsetY??0)*ease)*cell,angle:(rotation?.angle??0)*ease};
  for(const c of active.cells)block(ctx,{x:center.x+(c.x-size.width/2)*cell+1,y:center.y+(c.y-size.height/2)*cell+1,width:Math.max(1,cell-2),height:Math.max(1,cell-2)},active.color,false,center);

 }
 if(view.coopPlayers)for(const player of live){if(player.waiting)continue;const a=player.state.active,d=dimensions(a.cells),x=b.x+(a.x+d.width/2)*cell,y=b.y+Math.min(b.height-16,a.y>=1?Math.max(0,a.y*cell-16):(a.y+d.height)*cell+2);text(ctx,`P${player.playerId+1}`,x+1,y+1,14,'#100d1c','center',800);text(ctx,`P${player.playerId+1}`,x,y,14,coopPlayerColor(player.playerId),'center',800);}
 for(const drop of view.drops??[]){
  const fade=Math.max(0,1-drop.age/460),impact=1-(1-Math.min(1,drop.age/380))**3;
  ctx.save();ctx.globalAlpha=fade;
  const columns=dropFootprint(drop.piece);
  const silhouette=(startY:number)=>{
   const points:{x:number;y:number}[]=[];
   columns.forEach((column,i)=>{const x=b.x+(drop.piece.x+column.x)*cell,y=b.y+(startY+column.top)*cell;points.push({x,y},{x:x+cell,y});});
   for(const column of [...columns].reverse()){const x=b.x+(drop.piece.x+column.x)*cell,y=b.y+(drop.piece.y+column.bottom+1)*cell;points.push({x:x+cell,y},{x,y});}
   pixelPolygon(ctx,points);
  };
  if(!view.reducedMotion&&drop.distance>0&&drop.age<180){
   const tail=ctx.createLinearGradient(0,b.y+drop.fromY*cell,0,b.y+(drop.piece.y+dimensions(drop.piece.cells).height)*cell);tail.addColorStop(0,'#ffe2a400');tail.addColorStop(1,'#ffe2a488');ctx.fillStyle=tail;silhouette(drop.fromY);
  }
  ctx.fillStyle='#fff3d4';ctx.globalAlpha=fade*Math.max(0,1-drop.age/240)*.75;silhouette(drop.piece.y);ctx.globalAlpha=fade;
  const d=dimensions(drop.piece.cells),x=b.x+(drop.piece.x+d.width/2)*cell,y=b.y+(drop.piece.y+d.height)*cell;
  ctx.fillStyle='#ffe2a4';
  if(!view.reducedMotion){pixelEllipse(ctx,x,y,cell*(d.width/2+impact*2),cell*(.15+impact*.55));}
  ctx.restore();
 }
 renderClearEffects(ctx,b,view.effects??[],Boolean(view.reducedMotion),null,s.board[0].length);ctx.restore();ctx.restore();
 const latest=view.effects?.at(-1);
 const slots=notificationSlots(l.notifications,{pressure:view.pressure?.remainingMs!==undefined&&view.pressure.remainingMs!==null,attack:Boolean(view.attack&&view.attack.age<view.attack.duration),combo:Boolean(latest&&latest.age<(latest.event.chain>1?1000:700))},{board:b,state:s});
 if(slots.pressure){const r={...slots.pressure,x:slots.pressure.x+slots.pressure.width-Math.min(44,slots.pressure.width),width:Math.min(44,slots.pressure.width)};renderAttackPressure(ctx,b,view.pressure,r,notificationOpacity(r,b,s));}
 if(slots.attack)renderAttackNotice(ctx,b,view.attack,view.playerId,Boolean(view.localVersus&&!view.humanPlayers),Boolean(view.reducedMotion),slots.attack,notificationOpacity(slots.attack,b,s));
 if(slots.combo)renderClearNotice(ctx,slots.combo,view.effects??[],Boolean(view.reducedMotion),notificationOpacity(slots.combo,b,s),diff.level);
 const localPreviews=view.coopPlayers&&view.localCoopPlayers&&view.localCoopPlayers.length>1?coopPreviewPanels(l,view.localCoopPlayers):[];
 if(localPreviews.length){for(const panel of localPreviews){const player=view.coopPlayers?.find(player=>player.playerId===panel.playerId);if(!player)continue;box(ctx,panel.heading,'#30213f',coopPlayerColor(panel.playerId),0);text(ctx,`P${panel.playerId+1}`,panel.heading.x+panel.heading.width/2,panel.heading.y+3,16,coopPlayerColor(panel.playerId),'center',800);renderPreviews(ctx,player.state,panel.hold,panel.next,coopPlayerColor(panel.playerId));}}
 else renderPreviews(ctx,s,l.hold,l.next);
 if(view.camera){const c=view.camera,y=l.stats[2].y+l.stats[2].height+14;text(ctx,l.sidebar.width>=100?`P${c.playerId+1} · ${c.offset+1}–${c.offset+c.columns}`:`P${c.playerId+1}`,l.sidebar.x,y,12,playerTint(c.playerId));box(ctx,{x:l.sidebar.x,y:y+20,width:l.sidebar.width,height:6},'#30213f');box(ctx,{x:l.sidebar.x+l.sidebar.width*c.offset/c.total,y:y+20,width:Math.max(2,l.sidebar.width*c.columns/c.total),height:6},playerTint(c.playerId));}

 if(view.miniOpponent)renderMiniOpponent(ctx,l,view.miniOpponent,view.result);
 opponents.forEach((other,i)=>renderMiniOpponent(ctx,l,other.state,other.result,l.opponents[i],other.name??`P${other.playerId+1}`,true,other.activePieces));
 if(view.chat?.length)renderChatOverlay(ctx,b,view.chat);
 if(view.eliminated){text(ctx,'OUT',b.x+b.width/2,b.y+b.height*.4,28,'#ffa9c9','center',900);l.targets=[];return l;}
 if(view.menuBlocked)for(const target of l.targets)if(target.command==='restart'||target.command==='exit'){target.disabled=true;if(target.command==='restart')target.label='선택 대기';}
 const runningLayout=s.status==='running'?l:arenaLayout(width,height,'running',undefined,view.duelPanel,Boolean(view.miniOpponent),s.board.length,view.miniOpponent?.board.length,s.board[0].length);
 if(!view.spectator)for(const t of runningLayout.targets)button(ctx,t);
 if(view.spectator){
  l.targets=[];
  if(s.status==='over')text(ctx,view.result??'OUT',b.x+b.width/2,b.y+b.height*.4,24,'#ffe66d','center',900);
  return l;
 }
 if(s.status!=='running'){
  ctx.fillStyle='#1c1329ce';ctx.fillRect(0,0,width,height);
  if(s.status==='over'&&!view.reducedMotion)partyBurst(ctx,{x:width*.15,y:height*.04,width:width*.7,height:height*.9},s.pieces+2026,view.endAge??0,4,true);
  const progress=Math.max(0,Math.min(1,view.menuProgress??1));
  if(progress<1)for(const target of l.targets)target.disabled=true;
  ctx.save();
  const scale=view.reducedMotion?1:.82+.18*(1-(1-progress)**3),cx=l.menu.x+l.menu.width/2,cy=l.menu.y+l.menu.height/2;
  ctx.translate(cx,cy);ctx.scale(scale,scale);ctx.translate(-cx,-cy);ctx.globalAlpha=progress;
  box(ctx,l.menu,'#34233f','#ac7f9f',14);
  if(selection){
   text(ctx,view.result?`${tr(view.result)} · 최악의 블록`:'최악의 블록',l.menu.x+22,l.menu.y+40,21,'#ffe2a4','left',800);
   text(ctx,`${s.score.toLocaleString()}점 · ${s.collection.maxCells}칸`,l.menu.x+22,l.menu.y+75,10,'#cfb4d4');
   for(const t of l.targets){
    if(t.command==='pick-shape'){
     const selected=t.selectionIndex===selection.selected;
     box(ctx,t,selected?'#654267':'#291e37',selected?'#ffe2a4':'#775c80',8);
     const shape=s.collection.shapes[t.selectionIndex!];preview(ctx,shape,{x:t.x+7,y:t.y+6,width:t.width-14,height:t.height-22});
     text(ctx,`${shape.cells.length}칸${selected?tr(' · 선택'):''}`,t.x+t.width/2,t.y+t.height-13,9,selected?'#ffe2a4':'#b69cbd','center');
    }else button(ctx,t,t.command==='confirm-shape');
   }
   const previous=l.targets.find(t=>t.command==='previous-shapes')!;
   text(ctx,`${selection.selected+1} / ${selection.count}`,l.menu.x+l.menu.width/2,previous.y+8,9,'#bfa3c7','center');
   ctx.restore();return l;
  }
  text(ctx,s.status==='over'?(view.result??'게임 오버'):'일시정지',l.menu.x+22,l.menu.y+42,21,'#ffe2a4','left',800);
  if(s.status==='over'){text(ctx,`${s.score.toLocaleString()} 점`,l.menu.x+22,l.menu.y+82,27,'#ffa9c9');text(ctx,`${s.lines}줄 · ${s.bestCombo} COMBO`,l.menu.x+22,l.menu.y+122,11,'#c6acce');}
  l.targets.forEach((t,i)=>button(ctx,t,i===view.menuIndex));
  ctx.restore();
 }
 return l;
}
function renderPreviews(ctx:CanvasRenderingContext2D,s:GameState,hold:Rect,next:Rect,color?:string){
 box(ctx,hold,'#2c203b88',s.holdUsed?'#806087':color??'#6b4f70');label(ctx,hold.width<76?'H':'HOLD',hold.x+6,hold.y+(hold.height<40?2:9));
 if(s.held){ctx.globalAlpha=s.holdUsed?.5:1;preview(ctx,s.held,{x:hold.x+6,y:hold.y+(hold.height<40?18:22),width:hold.width-12,height:Math.max(1,hold.height-(hold.height<40?22:26))});ctx.globalAlpha=1;}else text(ctx,'＋',hold.x+hold.width/2,hold.y+Math.max(18,(hold.height-20)/2),20,'#5d748b','center');
 box(ctx,next,'#2c203b88',s.incoming.length?'#ff5378':color??'#6b4f70');label(ctx,next.width<76?'N':'NEXT',next.x+8,next.y+9);
 const previews=next.height<34?[]:previewQueue(s).slice(0,next.height<80?1:next.height<150?2:3),row=previews.length?(next.height-26)/previews.length:0;
 previews.forEach((shape,i)=>{
  const showCount=row>=36;
  ctx.globalAlpha=i===0?1:.55;
  preview(ctx,shape,{x:next.x+6,y:next.y+25+i*row,width:next.width-12,height:Math.max(1,row-(showCount?18:4))});
  if(showCount)text(ctx,`${shape.garbage?'! ':''}${shape.cells.length}칸`,next.x+next.width/2,next.y+25+(i+1)*row-14,14,shape.garbage?'#ff92a6':'#c0a5ca','center');
 });ctx.globalAlpha=1;
 if(s.incoming.length)text(ctx,next.width<76?'!':`!${s.incoming.length}`,next.x+next.width-5,next.y+9,14,'#ff92a6','right');

}
function renderWaiting(ctx:CanvasRenderingContext2D,l:ArenaLayout,view:CanvasView):ArenaLayout{
 const cx=l.width/2;label(ctx,`PLAYER ${view.playerId+1} / ${view.playerCount}`,28,64);
 text(ctx,'멀티플레이 준비 중',cx,l.height*.3,l.compact?24:34,'#c7ff87','center',700);
 const t:HitTarget={x:cx-100,y:l.height*.3+158,width:200,height:40,command:'exit',label:'메인 메뉴'};button(ctx,t,true);l.targets=[t];return l;
}

function renderDuel(ctx:CanvasRenderingContext2D,width:number,height:number,view:CanvasView):ArenaLayout{
 // The local board owns the screen center. The opponent is a peripheral preview.
 return renderArena(ctx,width,height,{...view,opponent:undefined,duelPanel:false,miniOpponent:view.opponent!.state});
}

function renderMiniOpponent(ctx:CanvasRenderingContext2D,l:ArenaLayout,state:GameState,result?:CanvasView['result'],rect?:Rect,name='CPU',direct=false,activePieces?:Piece[]){
 const r=rect??l.opponent;if(!r)return;
 const cell=(r.width-2)/state.board[0].length,x=r.x+1,y=r.y+1;
 label(ctx,state.active.garbage?`${name}!`:name,r.x,r.y-20);
 const paintSettled=(c:CanvasRenderingContext2D,x0:number,y0:number)=>{
  box(c,{x:x0-1,y:y0-1,width:r.width,height:r.height},'#141320',state.active.garbage?'#ff5378':'#93729d');
  c.save();c.beginPath();c.rect(x0,y0,cell*state.board[0].length,cell*state.board.length);c.clip();
  for(let row=0;row<state.board.length;row++)for(let col=0;col<state.board[0].length;col++)if(state.board[row][col])block(c,{x:x0+col*cell,y:y0+row*cell,width:Math.max(1,cell-1),height:Math.max(1,cell-1)},state.board[row][col]);
  c.restore();
 };
 if(!arenaRasterCache.draw(ctx,`mini:${boardRasterId(state.board)}:${state.active.garbage}`,r.width,r.height,c=>paintSettled(c,1,1),r.x,r.y))paintSettled(ctx,x,y);
 ctx.save();ctx.beginPath();ctx.rect(x,y,cell*state.board[0].length,cell*state.board.length);ctx.clip();
 for(const active of activePieces??[state.active])for(const c of active.cells)if(active.y+c.y>=0)block(ctx,{x:x+(active.x+c.x)*cell,y:y+(active.y+c.y)*cell,width:Math.max(1,cell-1),height:Math.max(1,cell-1)},active.color);
 if(result||state.status==='over')text(ctx,result?(direct?result:result==='DRAW'?'DRAW':result==='WIN'?'LOSE':'WIN'):'OUT',x+cell*state.board[0].length/2,y+cell*8,16,'#ffe66d','center',900);
 ctx.restore();
}
