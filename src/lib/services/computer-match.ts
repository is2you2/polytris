import { createAttackPressure } from './attack-pressure.ts';
import type { Action } from './game-rules.ts';
import { mixSeed } from './game-random.ts';
import { attackExperience, attackSize, type GameState } from './game-rules.ts';
export type MatchResult='WIN'|'LOSE'|'DRAW';
export type MatchPlayer={readonly state:GameState;receive(cells:number,seed:number,from?:number,experience?:number):void;adjustExperience(delta:number):void;end():void;act(action:Action):void};
/** One host owns both boards; gifts preserve base indices while transferring difficulty XP. */
export function createComputerMatch(players:[MatchPlayer,MatchPlayer],seed:number){
 const pressure=players.map(()=>createAttackPressure(players.length));
 const seen=[0,0];let serial=0,result:MatchResult|null=null;
 return {
  get result(){return result;},
  get pressures(){pressure.forEach((gate,i)=>gate.sync(players[i].state));return pressure.map(gate=>gate.state);},
  tick(elapsed:number){
   this.resolve();if(result)return;
   const forced=players.flatMap((player,i)=>pressure[i].tick(player.state,elapsed)?[i]:[]);
   forced.forEach(i=>players[i].act('drop'));
   this.resolve();forced.forEach(i=>pressure[i].afterDrop(players[i].state));
  },
  resolve(){
   if(result)return result;
   // Snapshot every sender before applying any deliveries: simultaneous attacks are symmetric.
   const before=players.map(player=>player.state),gifts:{from:number;cells:number;experience:number}[]=[];
   for(let from=0;from<2;from++){
    const event=before[from].lastEvent;
    if(!event||seen[from]===event.id||before[from].status==='over')continue;seen[from]=event.id;
    const cells=attackSize(event.count,event.combo);
    if(cells&&before[1-from].status!=='over')gifts.push({from,cells,experience:attackExperience(before[from],before[1-from],cells)});
   }
   for(const {from,cells,experience} of gifts){players[from].adjustExperience(-experience);players[1-from].receive(cells,mixSeed(seed,++serial+0xa770),from,experience);}
   const over=players.map(player=>player.state.status==='over');
   if(over.some(Boolean)){result=over[0]&&over[1]?'DRAW':over[0]?'LOSE':'WIN';players.forEach(player=>player.end());}
   return result;
  }
 };
}
