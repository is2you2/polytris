import { complexShape } from './game-rules.ts';

const STEP=300,HOLD=550,FALL=850;
/** Visual randomness never consumes the gameplay piece sequence. */
export function createTitleBlocks(random:()=>number=Math.random){
 const next=()=>complexShape(4+Math.floor(random()*9),random);
 let shape=next(),start=0;
 return {
  frame(time:number){
   if(time<start){shape=next();start=time;}
   let duration=shape.cells.length*STEP+HOLD+FALL;
   while(time-start>=duration){start+=duration;shape=next();duration=shape.cells.length*STEP+HOLD+FALL;}
   const age=time-start,build=shape.cells.length*STEP;
   const count=Math.min(shape.cells.length,Math.floor(age/STEP)+1);
   return {shape,cells:shape.cells.slice(0,count),count,target:shape.cells.length,fall:Math.max(0,(age-build-HOLD)/FALL),newCellAge:age%STEP,phase:age<build?'grow':age<build+HOLD?'hold':'fall'};
  }
 };
}
