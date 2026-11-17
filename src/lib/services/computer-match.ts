import { createAttackPressure } from './attack-pressure.ts';
import type { Action } from './game-rules.ts';
import { mixSeed } from './game-random.ts';
import { attackSize, type GameState } from './game-rules.ts';
export type MatchResult='WIN'|'LOSE'|'DRAW';
export type MatchPlayer={readonly state:GameState;receive(cells:number,seed:number,from?:number):void;end():void;act(action:Action):void};
/** One host owns both boards; an attack never changes the seeded base piece sequence. */
export function createComputerMatch(players:[MatchPlayer,MatchPlayer],seed:number){
 const pressure=players.map(()=>createAttackPressure(players.length));
 const seen=[0,0];let serial=0,result:MatchResult|null=null;
 return {
  get result(){return result;},
  get pressures(){pressure.forEach((gate,i)=>gate.sync(players[i].state));return pressure.map(gate=>gate.state);},
  tick(elapsed:number){
   this.resolve();if(result)return;
   for(let i=0;i<players.length&&!result;i++)if(pressure[i].tick(players[i].state,elapsed)){
    players[i].act('drop');this.resolve();pressure[i].afterDrop(players[i].state);
   }
  },
  resolve(){
   if(result)return result;
   for(let from=0;from<2;from++){
    const event=players[from].state.lastEvent;
    if(!event||seen[from]===event.id)continue;seen[from]=event.id;
    const cells=attackSize(event.count,event.combo);
    if(cells&&players[1-from].state.status!=='over')players[1-from].receive(cells,mixSeed(seed,++serial+0xa770),from);
   }
   const over=players.map(player=>player.state.status==='over');
   if(over.some(Boolean)){result=over[0]&&over[1]?'DRAW':over[0]?'LOSE':'WIN';players.forEach(player=>player.end());}
   return result;
  }
 };
}
