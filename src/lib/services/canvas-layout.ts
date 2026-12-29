import {MAX_ROOM_PLAYERS} from './multiplayer-limits.ts';
import { sidebarWidth, boardMargin, minimumGutter, centredBoardSpace } from './board-profile.ts';
import type { Action } from './game-rules.ts';
export type Rect = { x: number; y: number; width: number; height: number };
export type CanvasCommand = Action | 'pause' | 'resume' | 'restart' | 'exit' | 'pick-shape' | 'confirm-shape' | 'previous-shapes' | 'next-shapes';
export type HitTarget = Rect & { command: CanvasCommand; label: string; disabled?: boolean; circle?: boolean; selectionIndex?:number };
export type ArenaLayout = {
 width: number; height: number; compact: boolean; landscape: boolean;
 board: Rect; stats: Rect[]; hold: Rect; next: Rect;
 targets: HitTarget[]; menu: Rect; footerY: number; opponent:Rect|null; opponents:Rect[]; sidebar:Rect; heading:Rect; dense:boolean; rows:number; notifications:Rect;
};
export function arenaLayout(width: number, height: number, status: string, selection?:{count:number;selected:number},duelPanel=false,opponentPreview=false,rows=20,opponentRows=rows,columns=10): ArenaLayout {
 const compact=!duelPanel&&(height>=width||opponentPreview),landscape=duelPanel||width>height&&height<470;
 const margin=boardMargin,available=height-margin*2;
 const cell=Math.max(1,Math.floor(Math.min(available/rows,centredBoardSpace(width)/columns)));
 const board={x:(width-cell*columns)/2,y:margin+(available-cell*rows)/2,width:cell*columns,height:cell*rows};
 const side=Math.max(minimumGutter(width),Math.min(sidebarWidth(width),Math.floor(board.x-margin-6)));
 const left=board.x-6-side,right=board.x+board.width+6;
 const short=height<420,micro=height<280,gap=micro?2:short?4:6;
 const sidebar={x:left,y:margin,width:side,height:available};
 const headingHeight=micro?16:20;
 const heading={x:left,y:margin,width:side,height:headingHeight};
 const pauseHeight=micro?20:short?24:28,statMin=micro?22:short?26:40,holdMin=micro?32:short?36:52,nextMin=micro?20:short?24:48;
 let opponent:Rect|null=null,opponentHeight=0;
 if(opponentPreview){
  const unit=Math.max(1,Math.floor(Math.min((side-4)/10,(available*.42-2)/opponentRows)));
  opponentHeight=unit*opponentRows+2;
 }
 const ui=available-headingHeight-pauseHeight-gap*6;
 const spare=Math.max(0,ui-statMin*3-holdMin-nextMin);
 const fit=Math.min(1,ui/(statMin*3+holdMin+nextMin));
 const statHeight=Math.max(10,Math.floor(statMin*fit))+Math.min(24,Math.floor(spare*.1));
 const holdHeight=Math.max(16,Math.floor(holdMin*fit))+Math.min(60,Math.floor(spare*.18));
 const pauseY=margin+headingHeight+gap;
 const stats=Array.from({length:3},(_,i)=>({x:left,y:pauseY+pauseHeight+gap+i*(statHeight+gap),width:side,height:statHeight}));
 // Keep previews beside the board, separate from the statistics on the left.
 const previewHeight=opponentPreview?Math.floor(available*.42):available;
 const rightHoldHeight=Math.min(holdHeight,Math.max(32,Math.floor(previewHeight*.28)));
 const hold={x:right,y:margin,width:side,height:rightHoldHeight};
 const next={x:right,y:hold.y+hold.height+gap,width:side,height:Math.max(8,previewHeight-rightHoldHeight-gap)};
 if(opponentPreview){
  const unit=(opponentHeight-2)/opponentRows;
  opponent={x:right+(side-unit*10-2)/2,y:height-margin-opponentHeight,width:unit*10+2,height:opponentHeight};
 }
 const notifications={x:board.x+6,y:board.y+Math.round(board.height*.12),width:board.width-12,height:Math.min(200,Math.floor(board.height*.4))};
 const dense=statHeight<50;
 const targets:HitTarget[]=[{x:left+2,y:pauseY,width:side-4,height:pauseHeight,command:'pause',label:side<76?'II':'일시정지',disabled:status==='over'}];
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

 for(const rect of [board,...stats,hold,next,heading,sidebar,notifications,...targets,menu,...(opponent?[opponent]:[])]){rect.x=Math.round(rect.x);rect.y=Math.round(rect.y);rect.width=Math.round(rect.width);rect.height=Math.round(rect.height);}
 return {width,height,compact,landscape,board,stats,hold,next,targets,menu,opponent,opponents:opponent?[opponent]:[],sidebar,heading,dense,rows,notifications,footerY:height};
}
/** Local co-op controllers share the board but each needs an individual preview. */
export function coopPreviewPanels(layout:ArenaLayout,playerIds:readonly number[]){
 const ids=[...new Set(playerIds)].filter(id=>Number.isInteger(id)&&id>=0&&id<MAX_ROOM_PLAYERS).slice(0,4);
 const gap=8,top=layout.hold.y,bottom=layout.next.y+layout.next.height;
 const availableWidth=Math.max(layout.hold.width,layout.width-boardMargin-layout.hold.x);
 const columns=ids.length>=3&&availableWidth>=208?2:1,rows=Math.ceil(ids.length/columns);
 const width=Math.floor((availableWidth-gap*(columns-1))/columns),height=Math.floor((bottom-top-gap*Math.max(0,rows-1))/Math.max(1,rows));
 return ids.map((playerId,i)=>{
  const x=layout.hold.x+(i%columns)*(width+gap),y=top+Math.floor(i/columns)*(height+gap),heading={x,y,width,height:22},bodyY=y+26,bodyHeight=Math.max(1,height-26);
  if(height<150||width>=160){const half=Math.floor((width-6)/2);return {playerId,heading,hold:{x,y:bodyY,width:half,height:bodyHeight},next:{x:x+half+6,y:bodyY,width:width-half-6,height:bodyHeight}};}
  const holdHeight=Math.max(32,Math.floor(bodyHeight*.3));
  return {playerId,heading,hold:{x,y:bodyY,width,height:holdHeight},next:{x,y:bodyY+holdHeight+6,width,height:bodyHeight-holdHeight-6}};
 });
}
/** Reserve only the right gutter: the local board remains exactly centered. */
export function opponentPreviewRects(layout:ArenaLayout,count:number,rows:number):Rect[]{
 const total=Math.max(0,Math.min(3,Math.floor(count)));if(!total)return [];
 if(total===1&&layout.opponent)return [layout.opponent];
 const margin=8,gap=8,heading=20,startY=layout.next.y+layout.next.height+gap,available=Math.max(1,layout.height-margin-startY),side=layout.sidebar.width;
 const unit=Math.max(1,Math.floor(Math.min((side-4)/10,((available-gap*(total-1))/total-heading-2)/rows)));
 // Wide viewports have room beyond the HUD-width gutter. Use two rows instead of tiny tall stacks.
 const right=layout.board.x+layout.board.width+6,rightWidth=layout.width-margin-right;
 const gridUnit=Math.max(1,Math.floor(Math.min(((rightWidth-gap)/2-2)/10,((available-gap)/2-heading-2)/rows)));
 if(total===3&&(gridUnit>unit||(total*(unit*rows+2+heading)+gap*(total-1)>available&&rightWidth>=32))){
  const width=gridUnit*10+2,height=gridUnit*rows+2,slotWidth=(rightWidth-gap)/2;
  const top=layout.height-margin-(2*(height+heading)+gap);
  return Array.from({length:3},(_,i)=>({x:Math.round(i===2?right+(rightWidth-width)/2:right+(i%2)*(slotWidth+gap)+(slotWidth-width)/2),y:Math.round(top+heading+Math.floor(i/2)*(height+heading+gap)),width,height}));
 }
 const width=unit*10+2,height=unit*rows+2,group=total*(height+heading)+gap*(total-1),top=layout.height-margin-group;
 return Array.from({length:total},(_,i)=>({x:Math.round(layout.board.x+layout.board.width+6+(side-width)/2),y:Math.round(top+heading+i*(height+heading+gap)),width,height}));
}
export function hitTest(targets: HitTarget[], x: number, y: number): HitTarget | undefined {
 return [...targets].reverse().find(t=>!t.disabled && x>=t.x && x<=t.x+t.width && y>=t.y && y<=t.y+t.height);
}
export function canvasPoint(rect: Rect, clientX: number, clientY: number, width: number, height: number) {
 return {x:(clientX-rect.x)*width/rect.width,y:(clientY-rect.y)*height/rect.height};
}
