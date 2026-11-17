import type { Action } from './game-rules.ts';
export type Rect = { x: number; y: number; width: number; height: number };
export type CanvasCommand = Action | 'pause' | 'resume' | 'restart' | 'exit' | 'pick-shape' | 'confirm-shape' | 'previous-shapes' | 'next-shapes';
export type HitTarget = Rect & { command: CanvasCommand; label: string; disabled?: boolean; circle?: boolean; selectionIndex?:number };
export type ArenaLayout = {
 width: number; height: number; compact: boolean; landscape: boolean;
 board: Rect; stats: Rect[]; hold: Rect; next: Rect;
 targets: HitTarget[]; menu: Rect; footerY: number; opponent:Rect|null;
};
export function arenaLayout(width: number, height: number, status: string, selection?:{count:number;selected:number},duelPanel=false,opponentPreview=false): ArenaLayout {
 const compact = !duelPanel && (height >= width||opponentPreview);
 const landscape = duelPanel || width > height && height < 470;
 const pad = compact ? 12 : Math.min(44, width * .04);
 const smallPreview=opponentPreview&&compact&&height<540;
 const narrowDuel=duelPanel&&width<360;
 const header = smallPreview?24:landscape ? 46 : 64;
 const footer = 26;
 const statsHeight = compact ? (smallPreview?52:60) : 0;
 const top = header + statsHeight + (compact ? (smallPreview?8:10) : 0);
 const bottom = height - footer - 10;
 const side = compact ? 76 : landscape ? Math.min(140,Math.max(72,Math.floor(width*.2))) : Math.min(180, width * .18);
 const gap = compact ? 10 : landscape ? 12 : 24;
 const availableWidth = width - pad * 2 - (compact ? side + gap : 2 * (side + gap));
 const cell = Math.max(1, Math.floor(Math.min((bottom - top) / 20, availableWidth / 10)));
 const board = { x: compact ? pad + (availableWidth - cell * 10) / 2 : (width - cell * 10) / 2, y: top + Math.max(0, (bottom - top - cell * 20) / 2), width: cell * 10, height: cell * 20 };
 const stats: Rect[] = compact
  ? Array.from({length:3},(_,i)=>({x:pad+i*(width-pad*2+6)/3,y:header,width:(width-pad*2-12)/3,height:statsHeight}))
  : Array.from({length:3},(_,i)=>({x:board.x-gap-side,y:top+i*(landscape?62:112),width:side,height:landscape?56:102}));
 const right = compact ? width - pad - side : board.x + board.width + gap;
 const hold = { x:right,y:top,width:side,height:landscape?90:compact?104:116 };
 const next = { x:right,y:top+hold.height+10,width:side,height:Math.min(landscape?138:232,bottom-top-hold.height-10) };
 let opponent:Rect|null=null;
 if(opponentPreview&&compact){
  const available=bottom-top;
  hold.height=Math.min(80,Math.max(48,Math.floor(available*.2)));
  next.y=hold.y+hold.height+8;next.height=Math.min(120,Math.max(40,Math.floor(available*(available<240?.2:.28))));
  const cell=Math.max(1,Math.floor(Math.min((side-4)/10,(bottom-next.y-next.height-24)/20)));
  opponent={x:right+(side-cell*10-2)/2,y:next.y+next.height+22,width:cell*10+2,height:cell*20+2};
 }
 if(narrowDuel){
  const margin=8,sidebar=64,spacing=8,boardTop=height<320?64:70,boardBottom=height-24;
  const unit=Math.max(1,Math.floor(Math.min((width-margin*2-sidebar-spacing)/10,(boardBottom-boardTop)/20)));
  board.x=Math.floor((width-unit*10-sidebar-spacing)/2);board.y=boardTop+Math.floor((boardBottom-boardTop-unit*20)/2);board.width=unit*10;board.height=unit*20;
  stats.forEach((r,i)=>Object.assign(r,{x:margin+i*(width-margin*2)/3,y:26,width:(width-margin*2)/3-4,height:36}));
  Object.assign(hold,{x:board.x+board.width+spacing,y:boardTop,width:sidebar,height:70});
  Object.assign(next,{x:hold.x,y:hold.y+hold.height+8,width:sidebar,height:Math.max(1,Math.min(176,boardBottom-hold.y-hold.height-8))});
 }
 // Only game UI lives in the bitmap. Device controllers are separate DOM components.
 const targets: HitTarget[] = [{x:width-pad-100,y:14,width:100,height:30,command:'pause',label:'일시정지',disabled:status==='over'}];
 if(narrowDuel||smallPreview)Object.assign(targets[0],{x:width-(narrowDuel?8:12)-(narrowDuel?32:100),y:4,width:narrowDuel?32:100,height:24,label:narrowDuel?'II':'일시정지'});
 const menuWidth = selection?Math.min(440,width-32):Math.min(320,width-40);
 const menuHeight = Math.min(selection?372:status==='over'?276:250,height-24);
 const menu = {x:(width-menuWidth)/2,y:selection&&compact&&height<650?Math.min(50,(height-menuHeight)/2):(height-menuHeight)/2,width:menuWidth,height:menuHeight};
 if(selection){
  targets.length=0;
  const page=Math.floor(selection.selected/6),start=page*6;
  const visible=Math.min(6,selection.count-start),columns=Math.min(3,visible),rows=Math.ceil(visible/columns);
  const gridHeight=Math.min(168,menu.height-184),cellWidth=(menu.width-44)/columns,cellHeight=gridHeight/rows;
  for(let index=start;index<Math.min(start+6,selection.count);index++){
   const local=index-start;
   targets.push({x:menu.x+22+(local%columns)*cellWidth+3,y:menu.y+98+Math.floor(local/columns)*cellHeight+3,width:cellWidth-6,height:cellHeight-6,command:'pick-shape',selectionIndex:index,label:`블록 ${index+1}`});
  }
  const pagerY=menu.y+98+gridHeight+8;
  targets.push({x:menu.x+22,y:pagerY,width:34,height:26,command:'previous-shapes',label:'←',disabled:page===0});
  targets.push({x:menu.x+menu.width-56,y:pagerY,width:34,height:26,command:'next-shapes',label:'→',disabled:start+6>=selection.count});
  targets.push({x:menu.x+22,y:menu.y+menu.height-48,width:menu.width-44,height:32,command:'confirm-shape',label:'이 블록으로 기록하기'});
 }else if(status!=='running'){
  targets.length=0;
  const commands:CanvasCommand[]=status==='paused'?['resume','restart','exit']:['restart','exit'];
  const labels={resume:'계속 즐기기',restart:status==='over'?'한 판 더!':'다시 시작',exit:'메인 메뉴'};
  commands.forEach((command,i)=>targets.push({x:menu.x+22,y:menu.y+(status==='over'?155:100)+i*42,width:menuWidth-44,height:34,command,label:labels[command as keyof typeof labels]}));
 }

 for(const rect of [board,...stats,hold,next,...targets,menu,...(opponent?[opponent]:[])]){rect.x=Math.round(rect.x);rect.y=Math.round(rect.y);rect.width=Math.round(rect.width);rect.height=Math.round(rect.height);}
 return {width,height,compact,landscape,board,stats,hold,next,targets,menu,opponent,footerY:height-footer};
}
export function hitTest(targets: HitTarget[], x: number, y: number): HitTarget | undefined {
 return [...targets].reverse().find(t=>!t.disabled && x>=t.x && x<=t.x+t.width && y>=t.y && y<=t.y+t.height);
}
export function canvasPoint(rect: Rect, clientX: number, clientY: number, width: number, height: number) {
 return {x:(clientX-rect.x)*width/rect.width,y:(clientY-rect.y)*height/rect.height};
}
