import type { GameState } from './game-rules.ts';
export type AttackEffect={id:number;age:number;duration:number;from?:number;fromLabel?:string;toLabel?:string;cells:number;experience?:number};
/** A queue delivery is silent; announce only when the attack becomes the active controller piece. */
export function createAttackEffects(){
 let current:AttackEffect|null=null,serial=0;
 return {
  get current(){return current;},
  consume(before:GameState,after:GameState){
   const spawned=before.pieces!==after.pieces||(!before.holdUsed&&after.holdUsed);
   if(!spawned)return;
   const retrievedHold=!before.holdUsed&&after.holdUsed&&before.held!==null;
   if(retrievedHold||!after.active.garbage||after.status!=='running'){current=null;return;}
   current={id:++serial,age:0,duration:1600,from:after.active.attackFrom,cells:after.active.cells.length,experience:after.active.attackExperience??0};
  },
  tick(elapsed:number){if(current){current={...current,age:current.age+elapsed};if(current.age>=current.duration)current=null;}},
  clear(){current=null;serial=0;}
 };
}
