import {MAX_ROOM_PLAYERS,type Team} from './multiplayer-limits.ts';
import {forcePlayerDrop} from './drop-control.ts';
import { createAttackPressure } from './attack-pressure.ts';
import type { Action } from './game-rules.ts';
import { mixSeed } from './game-random.ts';
import { attackExperience, attackSize, gameDifficulty, type GameState } from './game-rules.ts';
export type MatchResult='WIN'|'LOSE'|'DRAW';
export type MatchPlayer={readonly state:GameState;receive(cells:number,seed:number,from?:number,experience?:number):void;adjustExperience(delta:number):void;end():void;act(action:Action):void;forceDrop?():void};
/** One host owns both boards; gifts preserve base indices while transferring difficulty XP. */
export function createVersusMatch(players:MatchPlayer[],seed:number,activeIds=players.map((_,i)=>i),teams?:Readonly<Record<number,Team>>){
 if(players.length<2||players.length>MAX_ROOM_PLAYERS)throw new RangeError('Versus requires 2–64 players');
 const pressure=players.map(()=>createAttackPressure());
 const seen=players.map(()=>0);let serial=0,result:MatchResult|null=null,results:MatchResult[]|null=null;
 return {
  get result(){return result;},
  get results(){return results;},
  get pressures(){pressure.forEach((gate,i)=>gate.sync(players[i].state));return pressure.map(gate=>gate.state);},
  tick(elapsed:number){
   this.resolve();if(result)return;
   const forced=players.flatMap((player,i)=>pressure[i].tick(player.state,elapsed)?[i]:[]);
   forced.forEach(i=>forcePlayerDrop(players[i]));
   this.resolve();forced.forEach(i=>pressure[i].afterDrop(players[i].state));
  },
  resolve(){
   if(result)return result;
   // Snapshot every sender before applying any deliveries: simultaneous attacks are symmetric.
   const before=players.map(player=>player.state),gifts:{from:number;to:number;cells:number;experience:number}[]=[];
   for(let from=0;from<players.length;from++){
    const event=before[from].attackEvent;
    if(!activeIds.includes(from)||!event||seen[from]===event.id||before[from].status==='over')continue;seen[from]=event.id;
    let to=-1;for(let step=1;step<players.length;step++){const candidate=(from+step)%players.length;if(activeIds.includes(candidate)&&before[candidate].status!=='over'&&(!teams||teams[candidate]!==teams[from])){to=candidate;break;}}
    if(event.cells&&to>=0){const cells=attackSize(event.lines,event.combo,gameDifficulty(before[to]).level);gifts.push({from,to,cells,experience:attackExperience(before[from],before[to],cells)});}
   }
   for(const {from,to,cells,experience} of gifts){players[from].adjustExperience(-experience);players[to].receive(cells,mixSeed(seed,++serial+0xa770),from,experience);}
   const over=players.map((player,i)=>!activeIds.includes(i)||player.state.status==='over');
   const survivors=activeIds.filter(id=>!over[id]),remainingTeams=teams?new Set(survivors.map(id=>teams[id])):null;
   if(remainingTeams?remainingTeams.size<=1:survivors.length<=1){results=over.map((v,id)=>survivors.length===0?'DRAW':teams?activeIds.includes(id)&&teams[id]===teams[survivors[0]]?'WIN':'LOSE':v?'LOSE':'WIN');result=results[0];players.forEach(player=>player.end());}
   return result;
  }
 };
}

export function createComputerMatch(players:[MatchPlayer,MatchPlayer],seed:number){return createVersusMatch(players,seed);}
