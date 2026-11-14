import type { Action } from './game-rules.ts';
export type Rect = { x: number; y: number; width: number; height: number };
export type CanvasCommand = Action | 'pause' | 'resume' | 'restart' | 'exit';
export type HitTarget = Rect & { command: CanvasCommand; label: string; disabled?: boolean; circle?: boolean };
export type ArenaLayout = {
 width: number; height: number; compact: boolean; landscape: boolean;
 board: Rect; stats: Rect[]; hold: Rect; next: Rect;
 targets: HitTarget[]; menu: Rect; footerY: number;
};
export function arenaLayout(width: number, height: number, status: string): ArenaLayout {
 const compact = height >= width;
 const landscape = width > height && height < 470;
 const pad = compact ? 12 : Math.min(44, width * .04);
 const header = landscape ? 46 : 64;
 const footer = 26;
 const statsHeight = compact ? 60 : 0;
 const top = header + statsHeight + (compact ? 10 : 0);
 const bottom = height - footer - 10;
 const side = compact ? 76 : landscape ? 140 : Math.min(180, width * .18);
 const gap = compact ? 10 : 24;
 const availableWidth = width - pad * 2 - (compact ? side + gap : 2 * (side + gap));
 const cell = Math.max(1, Math.min((bottom - top) / 20, availableWidth / 10));
 const board = { x: compact ? pad + (availableWidth - cell * 10) / 2 : (width - cell * 10) / 2, y: top + Math.max(0, (bottom - top - cell * 20) / 2), width: cell * 10, height: cell * 20 };
 const stats: Rect[] = compact
  ? Array.from({length:3},(_,i)=>({x:pad+i*(width-pad*2+6)/3,y:header,width:(width-pad*2-12)/3,height:60}))
  : Array.from({length:3},(_,i)=>({x:board.x-gap-side,y:top+i*(landscape?62:112),width:side,height:landscape?56:102}));
 const right = compact ? width - pad - side : board.x + board.width + gap;
 const hold = { x:right,y:top,width:side,height:landscape?90:compact?104:116 };
 const next = { x:right,y:top+hold.height+10,width:side,height:Math.min(landscape?138:232,bottom-top-hold.height-10) };
 // Only game UI lives in the bitmap. Device controllers are separate DOM components.
 const targets: HitTarget[] = [{x:width-pad-100,y:14,width:100,height:30,command:'pause',label:'일시정지',disabled:status==='over'}];
 const menuWidth = Math.min(320,width-40);
 const menuHeight = status==='over'?276:250;
 const menu = {x:(width-menuWidth)/2,y:(height-menuHeight)/2,width:menuWidth,height:menuHeight};
 if (status!=='running') {
  targets.length=0;
  const commands: CanvasCommand[] = status==='paused'?['resume','restart','exit']:['restart','exit'];
  const labels = {resume:'계속 즐기기',restart:status==='over'?'한 판 더!':'다시 시작',exit:'메인 메뉴'};
  commands.forEach((command,i)=>targets.push({x:menu.x+22,y:menu.y+(status==='over'?155:100)+i*42,width:menuWidth-44,height:34,command,label:labels[command as keyof typeof labels]}));
 }
 return {width,height,compact,landscape,board,stats,hold,next,targets,menu,footerY:height-footer};
}
export function hitTest(targets: HitTarget[], x: number, y: number): HitTarget | undefined {
 return [...targets].reverse().find(t=>!t.disabled && x>=t.x && x<=t.x+t.width && y>=t.y && y<=t.y+t.height);
}
export function canvasPoint(rect: Rect, clientX: number, clientY: number, width: number, height: number) {
 return {x:(clientX-rect.x)*width/rect.width,y:(clientY-rect.y)*height/rect.height};
}
