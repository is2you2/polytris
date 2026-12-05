import {forcePlayerDrop} from './drop-control.ts';
import { createBotClient } from './bot-client.ts';
import { botProfiles, type BotLevel } from './bot-planner.ts';
import type { Action, GameState } from './game-rules.ts';

/** One independent planner per computer; stale plans never control a later piece. */
export function createBotController(game:{readonly state:GameState;act:(action:Action)=>void;forceDrop?:()=>void},level:BotLevel,client=createBotClient()){
 let clock=0,nextDecision:number=botProfiles[level].delayMs,nextAction=0,requesting=false,disposed=false,expected='',actions:Action[]=[];
 const signature=()=>{const s=game.state;return `${s.pieces}:${s.active.x}:${s.active.y}:${s.active.cells.map(c=>`${c.x},${c.y}`).join(';')}:${s.incoming.length}`;};
 return {
  tick(elapsed:number){
   if(disposed||game.state.status!=='running')return;
   clock+=elapsed;
   if(actions.length&&signature()!==expected){actions=[];nextDecision=clock;}
   if(actions.length&&clock>=nextAction){
    const action=actions.shift()!,before=game.state;if(action==='drop')forcePlayerDrop(game);else game.act(action);
    if(game.state===before){actions=[];nextDecision=clock;}
    expected=signature();nextAction=clock+({easy:105,normal:65,hard:30}[level]);
    if(action==='drop'){actions=[];nextDecision=clock+botProfiles[level].delayMs;}
   }
   if(actions.length||requesting||clock<nextDecision||game.state.status!=='running')return;
   requesting=true;const key=signature();
   void client.request(game.state,level).then(plan=>{
    if(disposed)return;requesting=false;
    if(game.state.status!=='running'||signature()!==key){nextDecision=clock;return;}
    actions=plan?.actions??['drop'];expected=key;nextAction=clock;
   }).catch(()=>{requesting=false;nextDecision=clock+botProfiles[level].delayMs;});
  },
  dispose(){disposed=true;actions=[];client.dispose();}
 };
}
