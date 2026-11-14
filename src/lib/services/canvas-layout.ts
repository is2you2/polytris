import { actionControls, directionControls } from './game-controls.ts';
import type { Action } from './game-rules.ts';
export type Rect = { x: number; y: number; width: number; height: number };
export type CanvasCommand = Action | 'pause' | 'resume' | 'restart' | 'exit';
export type HitTarget = Rect & { command: CanvasCommand; label: string; key?: string; disabled?: boolean; circle?: boolean; overlay?: boolean };
export type ArenaLayout = {
 width: number; height: number; compact: boolean; landscape: boolean; touchControls: boolean;
 board: Rect; stats: Rect[]; hold: Rect; next: Rect;
 targets: HitTarget[]; menu: Rect; footerY: number; controller: Rect;
};
export function arenaLayout(width: number, height: number, status: string, holdUsed = false, touchControls = false): ArenaLayout {
 const compact = touchControls ? height >= width : width < 650 && height > width;
 const landscape = touchControls ? width > height : height < 470 && width > height;
 const pad = compact ? 12 : Math.min(44, width * .04);
 const header = landscape ? 46 : 64;
 const footer = 26;
 const controlsHeight = touchControls ? 0 : compact ? 128 : landscape ? 0 : 112;
 const statsHeight = compact ? 60 : 0;
 const top = header + statsHeight + (compact ? 10 : 0);
 const bottom = height - footer - controlsHeight - 10;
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
 const controller = touchControls ? {x:0,y:0,width,height} : {x:pad,y:height-footer-controlsHeight,width:width-pad*2,height:controlsHeight};
 const targets: HitTarget[] = [];
 if(touchControls){
  // The game keeps all available height; touch controls are a final translucent layer.
  const unit = Math.max(40,Math.min(54,Math.min(width,height)*.125));
  const spacing = 2;
  const inset = landscape ? Math.max(24,Math.min(48,width*.04)) : 12;
  const cy = landscape ? height*.64-(unit*3+spacing*2)/2 : height-footer-unit*3-spacing*2-12;
  for(const control of directionControls){
   const [col,row] = control.position==='up'?[1,0]:control.position==='left'?[0,1]:control.position==='right'?[2,1]:[1,2];
   targets.push({x:inset+col*(unit+spacing),y:cy+row*(unit+spacing),width:unit,height:unit,command:control.action,label:control.text,disabled:status!=='running',overlay:true});
  }
  const diameter = unit*.92;
  const actionGap = Math.max(8,unit*.2);
  const ax = width-inset-(diameter*3+actionGap*2);
  actionControls.forEach((control,i)=>targets.push({x:ax+i*(diameter+actionGap),y:cy+unit+(unit-diameter)/2,width:diameter,height:diameter,command:control.action,label:control.button,circle:true,overlay:true,disabled:status!=='running'||control.action==='hold'&&holdUsed}));
  targets.push({x:width/2-46,y:12,width:92,height:32,command:'pause',label:'START',disabled:status!=='running',overlay:true});
 }else{
 targets.push({x:width-pad-116,y:14,width:116,height:30,command:'pause',label:'일시정지',key:'Enter',disabled:status==='over'});
 const unit = compact ? (width<350?30:36) : landscape?30:30;
 const cy = landscape ? height-footer-112 : controller.y+4;
 const dx = landscape?pad:compact?pad:width/2-240;
 for (const control of directionControls) {
  const [col,row] = control.position==='up'?[1,0]:control.position==='left'?[0,1]:control.position==='right'?[2,1]:[1,2];
  targets.push({x:dx+col*(unit+2),y:cy+row*(unit+2),width:unit,height:unit,command:control.action,label:control.text,disabled:status!=='running'});
 }
 const diameter = compact ? (width<350?32:36) : 38;
 const actionGap = compact?9:18;
 const ax = landscape?width-pad-(diameter*3+actionGap*2):compact?width-pad-(diameter*3+actionGap*2):width/2+66;
 actionControls.forEach((control,i)=>targets.push({x:ax+i*(diameter+actionGap),y:cy+unit,width:diameter,height:diameter,command:control.action,label:control.button,key:control.key,circle:true,disabled:status!=='running'||control.action==='hold'&&holdUsed}));
 if (!landscape) targets.push({x:compact?dx+unit*3+12:width/2-42,y:cy+unit+6,width:compact?48:80,height:26,command:'pause',label:'ENTER',disabled:status!=='running'});
 }
 const menuWidth = Math.min(320,width-40);
 const menuHeight = status==='over'?276:250;
 const menu = {x:(width-menuWidth)/2,y:(height-menuHeight)/2,width:menuWidth,height:menuHeight};
 if (status!=='running') {
  targets.length=0;
  const commands: CanvasCommand[] = status==='paused'?['resume','restart','exit']:['restart','exit'];
  const labels = {resume:'계속하기',restart:'다시 시작',exit:'메인 메뉴'};
  commands.forEach((command,i)=>targets.push({x:menu.x+22,y:menu.y+(status==='over'?155:100)+i*42,width:menuWidth-44,height:34,command,label:labels[command as keyof typeof labels]}));
 }
 return {width,height,compact,landscape,touchControls,board,stats,hold,next,targets,menu,footerY:height-footer,controller};
}
export function hitTest(targets: HitTarget[], x: number, y: number): HitTarget | undefined {
 return [...targets].reverse().find(t=>!t.disabled && (t.circle ? ((x-t.x-t.width/2)/(t.width/2))**2+((y-t.y-t.height/2)/(t.height/2))**2<=1 : x>=t.x && x<=t.x+t.width && y>=t.y && y<=t.y+t.height));
}
export function canvasPoint(rect: Rect, clientX: number, clientY: number, width: number, height: number) {
 return {x:(clientX-rect.x)*width/rect.width,y:(clientY-rect.y)*height/rect.height};
}
