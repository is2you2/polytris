import { dimensions, ghostY, type Action, type GameState, type Piece } from './game-rules.ts';
export type RotationMotion = { age:number; angle:number; offsetX:number; offsetY:number; piece:number };
export type DropMotion = { age:number; piece:Piece; fromY:number; distance:number };
/** A top-down projection: one span per occupied column, regardless of tile count. */
export function dropFootprint(piece:Piece){
 const columns=new Map<number,{x:number;top:number;bottom:number}>();
 for(const cell of piece.cells){const column=columns.get(cell.x);if(column){column.top=Math.min(column.top,cell.y);column.bottom=Math.max(column.bottom,cell.y);}else columns.set(cell.x,{x:cell.x,top:cell.y,bottom:cell.y});}
 return [...columns.values()].sort((a,b)=>a.x-b.x);
}
/** Visual feedback is separate from collision, lock timing, and gameplay randomness. */
export function createPieceMotion(){
 let rotation:RotationMotion|null=null;
 let drops:DropMotion[]=[];
 return {
  get rotation(){return rotation;},
  get drops(){return drops;},
  consume(before:GameState,after:GameState,action:Action,landingY?:number){
   if(before===after||before.status!=='running')return;
   if(action==='rotate'||action==='rotateBack'){
    const old=dimensions(before.active.cells),next=dimensions(after.active.cells);
    const residual=rotation&&rotation.piece===before.pieces?Math.max(0,1-rotation.age/140)**3:0;
    rotation={age:0,piece:after.pieces,angle:(action==='rotate'?-Math.PI/2:Math.PI/2)+(rotation?.angle??0)*residual,
     offsetX:before.active.x+old.width/2-after.active.x-next.width/2+(rotation?.offsetX??0)*residual,
     offsetY:before.active.y+old.height/2-after.active.y-next.height/2+(rotation?.offsetY??0)*residual};
   }else if(action==='drop'){
    const y=landingY??ghostY(before);
    if(y<=before.active.y)return;
    drops=[...drops.slice(-3),{age:0,piece:{...before.active,y},fromY:before.active.y,distance:y-before.active.y}];rotation=null;
   }else if(action==='hold')rotation=null;
  },
  tick(elapsed:number){if(rotation){rotation={...rotation,age:rotation.age+elapsed};if(rotation.age>=140)rotation=null;}drops=drops.map(drop=>({...drop,age:drop.age+elapsed})).filter(drop=>drop.age<460);},
  clear(){rotation=null;drops=[];}
 };
}
