import type { Rect } from './canvas-layout.ts';
import { ghostY, type GameState } from './game-rules.ts';
export type NotificationSlots={pressure:Rect|null;attack:Rect|null;combo:Rect|null};
/** Empty columns count as zero stack height; holes below a column's surface do not. */
export function averageStackRow(state:Pick<GameState,'board'>){
 const rows=state.board.length,width=state.board[0].length;
 let total=0;
 for(let x=0;x<width;x++){
  const top=state.board.findIndex(row=>Boolean(row[x]));
  total+=top<0?rows:top;
 }
 return total/width;
}
/** Keep the whole notification group two cells above the average stack surface. */
export function notificationSlots(rail:Rect,active:{pressure:boolean;attack:boolean;combo:boolean},stack?:{board:Rect;state:GameState}):NotificationSlots{
 const result:NotificationSlots={pressure:null,attack:null,combo:null};
 const list=([{id:'pressure',height:52},{id:'attack',height:rail.width<48?44:rail.width<100?80:56},{id:'combo',height:rail.width<88?64:60}] as const).filter(item=>active[item.id]);
 if(!list.length)return result;
 const gap=4,space=Math.max(1,rail.height-gap*(list.length-1)),scale=Math.min(1,space/list.reduce((sum,item)=>sum+item.height,0));let y=rail.y;
 if(stack){
  const {board,state}=stack,cell=board.width/state.board[0].length;
  const height=list.reduce((sum,item)=>sum+Math.max(1,Math.floor(item.height*scale)),0)+gap*(list.length-1);
  const surface=board.y+averageStackRow(state)*cell;
  y=Math.round(Math.max(board.y+8,Math.min(board.y+board.height-height-8,surface-cell*2-height)));
 }
 for(const item of list){const height=Math.max(1,Math.floor(item.height*scale));result[item.id]={x:rail.x,y,width:rail.width,height};y+=height+gap;}
 return result;
}
/** Check the actual landing cells, including holes in irregular polyominoes. */
export function notificationOpacity(rect:Rect,board:Rect,state:GameState){
 const cell=board.width/state.board[0].length,y=ghostY(state);
 return state.active.cells.some(c=>{
  const left=board.x+(state.active.x+c.x)*cell,top=board.y+(y+c.y)*cell;
  return left<rect.x+rect.width&&left+cell>rect.x&&top<rect.y+rect.height&&top+cell>rect.y;
 }) ? .25 : 1;
}
