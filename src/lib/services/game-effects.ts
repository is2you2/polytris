import type { ClearEvent } from './game-rules.ts';
export type ClearEffect={event:ClearEvent;age:number;duration:number};
/** A render-only timeline; never consumes gameplay randomness or changes the board. */
export function createGameEffects(){
 let items:ClearEffect[]=[];
 let lastId=-1;
 return {
  get items(){return items;},
  consume(event:ClearEvent|null){
   if(!event||event.id===lastId)return;
   lastId=event.id;items=[...items.slice(-2),{event,age:0,duration:event.chain>1||event.count>1?1900:1650}];
  },
  tick(elapsed:number){items=items.map(effect=>({...effect,age:effect.age+elapsed})).filter(effect=>effect.age<effect.duration);},
  clear(){items=[];lastId=-1;}
 };
}
export function clearTitle(count:number){return count===1?'LINE CLEAR':count===2?'DOUBLE':count===3?'TRIPLE':count===4?'QUAD':`${count} LINES!`;}
