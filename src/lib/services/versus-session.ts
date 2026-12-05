import { createAttackPressure } from './attack-pressure.ts';
import { newGame, act, advance, forceDrop, receiveAttack, attackExperience, attackSize, gameDifficulty, adjustExperience, type Action, type GameState } from './game-rules.ts';
import { mixSeed } from './game-random.ts';
export type AttackDelivery={id:number;from:number;to:number;cells:number;experience:number;seed:number};
/** Future host-side match coordinator; renderers and WebRTC peers never advance their own copy. */
export function createVersusSession(playerCount:number,seed:number,rows=20){
 if(!Number.isInteger(playerCount)||playerCount<2||playerCount>4)throw new RangeError('Versus requires 2–4 players');
 let states=Array.from({length:playerCount},()=>newGame({mode:'versus',seed,rows}));
 const pressure=states.map(()=>createAttackPressure());
 let serial=0;
 let deliveries:AttackDelivery[]=[];
 function resolveAttacks(before:GameState[],after:GameState[]){
  const snapshot=states,planned:AttackDelivery[]=[];
  for(let playerId=0;playerId<playerCount;playerId++){
   const event=after[playerId].attackEvent;
   if(after[playerId].status==='over'||!event||event.id===before[playerId].attackEvent?.id||!event.cells)continue;
   let target=-1;
   for(let step=1;step<playerCount;step++){const candidate=(playerId+step)%playerCount;if(snapshot[candidate].status!=='over'){target=candidate;break;}}
   if(target<0)continue;
   const cells=attackSize(event.lines,event.combo,gameDifficulty(snapshot[target]).level);
   const experience=attackExperience(snapshot[playerId],snapshot[target],cells);
   planned.push({experience,id:++serial,from:playerId,to:target,cells,seed:mixSeed(seed,serial+0xa770)});
  }
  for(const delivery of planned){
   states=states.map((state,index)=>index===delivery.to?receiveAttack(state,delivery.cells,delivery.seed,delivery.from,delivery.experience):index===delivery.from?adjustExperience(state,-delivery.experience):state);
   deliveries.push(delivery);
  }
 }

 return {
  get states(){return states;},
  get pressures(){pressure.forEach((gate,i)=>gate.sync(states[i]));return pressure.map(gate=>gate.state);},
  act(playerId:number,action:Action){
   if(!states[playerId])throw new RangeError('Unknown player');
   const before=states;
   states=states.map((state,index)=>index===playerId?act(state,action):state);resolveAttacks(before,states);
  },
  forceDrop(playerId:number){
   if(!states[playerId])throw new RangeError('Unknown player');
   const before=states;states=states.map((state,index)=>index===playerId?forceDrop(state):state);resolveAttacks(before,states);
  },
  tick(elapsed:number){
   const before=states;
   states=states.map(state=>advance(state,elapsed));
   resolveAttacks(before,states);
   const forced=states.flatMap((state,i)=>pressure[i].tick(state,elapsed)?[i]:[]),previous=states;
   states=states.map((state,i)=>forced.includes(i)?forceDrop(state):state);resolveAttacks(previous,states);
   forced.forEach(i=>pressure[i].afterDrop(states[i]));
  },
  drainAttacks(){const result=deliveries;deliveries=[];return result;}
 };
}
