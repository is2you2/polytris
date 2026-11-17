import type { Action } from './game-rules.ts';
export type Rect = { x: number; y: number; width: number; height: number };
export type CanvasCommand = Action | 'pause' | 'resume' | 'restart' | 'exit' | 'pick-shape' | 'confirm-shape' | 'previous-shapes' | 'next-shapes';
export type HitTarget = Rect & { command: CanvasCommand; label: string; disabled?: boolean; circle?: boolean; selectionIndex?:number };
export type ArenaLayout = {
 width: number; height: number; compact: boolean; landscape: boolean;
 board: Rect; stats: Rect[]; hold: Rect; next: Rect;
 targets: HitTarget[]; menu: Rect; footerY: number;
};
export function arenaLayout(width: number, height: number, status: string, selection?:{count:number;selected:number},duelPanel=false): ArenaLayout {
 const compact = !duelPanel && height >= width;
 const landscape = duelPanel || width > height && height < 470;
 const pad = compact ? 12 : Math.min(44, width * .04);
 const header = landscape ? 46 : 64;
 const footer = 26;
 const statsHeight = compact ? 60 : 0;
 const top = header + statsHeight + (compact ? 10 : 0);
 const bottom = height - footer - 10;
 const side = compact ? 76 : landscape ? Math.min(140,Math.max(72,Math.floor(width*.2))) : Math.min(180, width * .18);
 const gap = compact ? 10 : landscape ? 12 : 24;
 const availableWidth = width - pad * 2 - (compact ? side + gap : 2 * (side + gap));
 const cell = Math.max(1, Math.floor(Math.min((bottom - top) / 20, availableWidth / 10)));
 const board = { x: compact ? pad + (availableWidth - cell * 10) / 2 : (width - cell * 10) / 2, y: top + Math.max(0, (bottom - top - cell * 20) / 2), width: cell * 10, height: cell * 20 };
 const stats: Rect[] = compact
  ? Array.from({length:3},(_,i)=>({x:pad+i*(width-pad*2+6)/3,y:header,width:(width-pad*2-12)/3,height:60}))
  : Array.from({length:3},(_,i)=>({x:board.x-gap-side,y:top+i*(landscape?62:112),width:side,height:landscape?56:102}));
 const right = compact ? width - pad - side : board.x + board.width + gap;
 const hold = { x:right,y:top,width:side,height:landscape?90:compact?104:116 };
 const next = { x:right,y:top+hold.height+10,width:side,height:Math.min(landscape?138:232,bottom-top-hold.height-10) };
 // Only game UI lives in the bitmap. Device controllers are separate DOM components.
 const targets: HitTarget[] = [{x:width-pad-100,y:14,width:100,height:30,command:'pause',label:'일시정지',disabled:status==='over'}];
 const menuWidth = selection?Math.min(440,width-32):Math.min(320,width-40);
 const menuHeight = selection?Math.min(372,height-24):status==='over'?276:250;
 const menu = {x:(width-menuWidth)/2,y:selection&&compact&&height<650?Math.min(50,(height-menuHeight)/2):(height-menuHeight)/2,width:menuWidth,height:menuHeight};
 if(selection){
  targets.length=0;
  const page=Math.floor(selection.selected/6),start=page*6;
  const visible=Math.min(6,selection.count-start),columns=Math.min(3,visible),rows=Math.ceil(visible/columns);
  const gridHeight=Math.min(168,menu.height-178),cellWidth=(menu.width-44)/columns,cellHeight=gridHeight/rows;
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

 for(const rect of [board,...stats,hold,next,...targets,menu]){rect.x=Math.round(rect.x);rect.y=Math.round(rect.y);rect.width=Math.round(rect.width);rect.height=Math.round(rect.height);}
 return {width,height,compact,landscape,board,stats,hold,next,targets,menu,footerY:height-footer};
}
export function hitTest(targets: HitTarget[], x: number, y: number): HitTarget | undefined {
 return [...targets].reverse().find(t=>!t.disabled && x>=t.x && x<=t.x+t.width && y>=t.y && y<=t.y+t.height);
}
export function canvasPoint(rect: Rect, clientX: number, clientY: number, width: number, height: number) {
 return {x:(clientX-rect.x)*width/rect.width,y:(clientY-rect.y)*height/rect.height};
}
