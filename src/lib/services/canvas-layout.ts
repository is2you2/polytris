import { sidebarWidth, boardMargin } from './board-profile.ts';
import type { Action } from './game-rules.ts';
export type Rect = { x: number; y: number; width: number; height: number };
export type CanvasCommand = Action | 'pause' | 'resume' | 'restart' | 'exit' | 'pick-shape' | 'confirm-shape' | 'previous-shapes' | 'next-shapes';
export type HitTarget = Rect & { command: CanvasCommand; label: string; disabled?: boolean; circle?: boolean; selectionIndex?:number };
export type ArenaLayout = {
 width: number; height: number; compact: boolean; landscape: boolean;
 board: Rect; stats: Rect[]; hold: Rect; next: Rect;
 targets: HitTarget[]; menu: Rect; footerY: number; opponent:Rect|null; sidebar:Rect; heading:Rect; dense:boolean; rows:number;
};
export function arenaLayout(width: number, height: number, status: string, selection?:{count:number;selected:number},duelPanel=false,opponentPreview=false,rows=20,opponentRows=rows): ArenaLayout {
 const compact=!duelPanel&&(height>=width||opponentPreview),landscape=duelPanel||width>height&&height<470;
 const margin=boardMargin,side=sidebarWidth(width),available=height-margin*2,short=height<420,micro=height<280,gap=micro?2:short?4:6;
 const sidebar={x:margin,y:margin,width:side,height:available};
 const headingHeight=micro?16:20;
 const heading={x:margin,y:margin,width:side,height:headingHeight};
 const pauseHeight=micro?20:short?24:28,statMin=micro?22:short?26:40,holdMin=micro?32:short?36:52,nextMin=micro?20:short?24:48;
 const baseMin=headingHeight+pauseHeight+gap*6+statMin*3+holdMin+nextMin;
 let opponent:Rect|null=null,opponentHeight=0;
 if(opponentPreview){
  const room=Math.max(opponentRows+2,available-baseMin-20-gap);
  const unit=Math.max(1,Math.floor(Math.min((side-4)/10,(available*.24-2)/opponentRows,(room-2)/opponentRows)));
  opponentHeight=unit*opponentRows+2;
 }
 const ui=available-headingHeight-pauseHeight-gap*6-(opponentPreview?opponentHeight+20+gap:0);
 const spare=Math.max(0,ui-statMin*3-holdMin-nextMin);
 const statHeight=statMin+Math.min(24,Math.floor(spare*.1));
 const holdHeight=holdMin+Math.min(60,Math.floor(spare*.18));
 const nextHeight=Math.max(nextMin,ui-statHeight*3-holdHeight);
 const pauseY=margin+headingHeight+gap;
 const stats=Array.from({length:3},(_,i)=>({x:margin,y:pauseY+pauseHeight+gap+i*(statHeight+gap),width:side,height:statHeight}));
 const hold={x:margin,y:stats[2].y+statHeight+gap,width:side,height:holdHeight};
 const next={x:margin,y:hold.y+hold.height+gap,width:side,height:nextHeight};
 if(opponentPreview){
  const unit=(opponentHeight-2)/opponentRows;
  opponent={x:margin+(side-unit*10-2)/2,y:next.y+next.height+20+gap,width:unit*10+2,height:opponentHeight};
 }
 const boardSpace=width-margin*2-side-8;
 const cell=Math.max(1,Math.floor(Math.min(available/rows,boardSpace/10)));
 const board={x:margin+side+8+(boardSpace-cell*10)/2,y:margin+(available-cell*rows)/2,width:cell*10,height:cell*rows};
 const dense=statHeight<50;
 const targets:HitTarget[]=[{x:margin+2,y:pauseY,width:side-4,height:pauseHeight,command:'pause',label:'일시정지',disabled:status==='over'}];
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

 for(const rect of [board,...stats,hold,next,heading,sidebar,...targets,menu,...(opponent?[opponent]:[])]){rect.x=Math.round(rect.x);rect.y=Math.round(rect.y);rect.width=Math.round(rect.width);rect.height=Math.round(rect.height);}
 return {width,height,compact,landscape,board,stats,hold,next,targets,menu,opponent,sidebar,heading,dense,rows,footerY:height};
}
export function hitTest(targets: HitTarget[], x: number, y: number): HitTarget | undefined {
 return [...targets].reverse().find(t=>!t.disabled && x>=t.x && x<=t.x+t.width && y>=t.y && y<=t.y+t.height);
}
export function canvasPoint(rect: Rect, clientX: number, clientY: number, width: number, height: number) {
 return {x:(clientX-rect.x)*width/rect.width,y:(clientY-rect.y)*height/rect.height};
}
