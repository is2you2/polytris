export type DpadDirection='up'|'down'|'left'|'right';
const DIAGONAL_EDGE=Math.tan(Math.PI/8);
/** Eight sectors with a small neutral center; diagonals press two adjacent directions. */
export function dpadDirections(x:number,y:number,width:number,height:number):DpadDirection[]{
 if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return [];
 const dx=(x-width/2)/(width/2),dy=(y-height/2)/(height/2),ax=Math.abs(dx),ay=Math.abs(dy);
 if(Math.hypot(dx,dy)<.18)return [];
 const directions:DpadDirection[]=[];
 if(ay>=ax*DIAGONAL_EDGE)directions.push(dy<0?'up':'down');
 if(ax>=ay*DIAGONAL_EDGE)directions.push(dx<0?'left':'right');
 return directions;
}
/** Every finger/direction has its own source, so sliding preserves held movement timers. */
export function createTouchDpad(port:{press:(source:string,direction:DpadDirection)=>void;release:(source:string)=>void}){
 const pointers=new Map<number,Set<DpadDirection>>();
 const source=(id:number,direction:DpadDirection)=>`touch-dpad-${id}-${direction}`;
 function release(id:number){for(const direction of pointers.get(id)??[])port.release(source(id,direction));pointers.delete(id);}
 return {
  update(id:number,x:number,y:number,width:number,height:number){
   const before=pointers.get(id)??new Set<DpadDirection>(),after=new Set(dpadDirections(x,y,width,height));
   for(const direction of before)if(!after.has(direction))port.release(source(id,direction));
   for(const direction of after)if(!before.has(direction))port.press(source(id,direction),direction);
   pointers.set(id,after);
  },release,
  releaseAll(){for(const id of [...pointers.keys()])release(id);}
 };
}
