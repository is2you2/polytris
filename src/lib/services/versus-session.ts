import { createAttackPressure } from './attack-pressure.ts';
import { newGame, act, advance, receiveAttack, type Action, type GameState } from './game-rules.ts';
import { mixSeed } from './game-random.ts';
export type AttackDelivery={id:number;from:number;to:number;cells:number;seed:number};
/** Future host-side match coordinator; renderers and WebRTC peers never advance their own copy. */
export function createVersusSession(playerCount:number,seed:number,rows=20){
 if(!Number.isInteger(playerCount)||playerCount<2||playerCount>4)throw new RangeError('Versus requires 2–4 players');
 let states=Array.from({length:playerCount},()=>newGame({mode:'versus',seed,rows}));
 const pressure=states.map(()=>createAttackPressure(playerCount));
 let serial=0;
 let deliveries:AttackDelivery[]=[];
 function resolveAttack(playerId:number,before:GameState,after:GameState){
  const event=after.lastEvent;
  if(!event||event.id===before.lastEvent?.id||!event.attackCells)return;
  let target=-1;
  for(let step=1;step<playerCount;step++){const candidate=(playerId+step)%playerCount;if(states[candidate].status!=='over'){target=candidate;break;}}
  if(target<0)return;
  const delivery={id:++serial,from:playerId,to:target,cells:event.attackCells,seed:mixSeed(seed,serial+0xa770)};
  states=states.map((state,index)=>index===target?receiveAttack(state,delivery.cells,delivery.seed,playerId):state);
  deliveries.push(delivery);
 }
 return {
  get states(){return states;},
  get pressures(){pressure.forEach((gate,i)=>gate.sync(states[i]));return pressure.map(gate=>gate.state);},
  act(playerId:number,action:Action){
   if(!states[playerId])throw new RangeError('Unknown player');
   const before=states[playerId],after=act(before,action);
   states=states.map((state,index)=>index===playerId?after:state);resolveAttack(playerId,before,after);
  },
  tick(elapsed:number){
   const before=states;
   states=states.map(state=>advance(state,elapsed));
   const advanced=states;
   before.forEach((state,index)=>resolveAttack(index,state,advanced[index]));
   for(let i=0;i<playerCount;i++)if(pressure[i].tick(states[i],elapsed)){
    const previous=states[i],after=act(previous,'drop');states=states.map((state,index)=>index===i?after:state);resolveAttack(i,previous,after);pressure[i].afterDrop(states[i]);
   }
  },
  drainAttacks(){const result=deliveries;deliveries=[];return result;}
 };
}
