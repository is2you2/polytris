import {MAX_ROOM_PLAYERS} from './multiplayer-limits.ts';
import { newCoop, coopAct, coopAdvance, coopProjection, coopGhostY,coopGhosts } from './coop-rules.ts';
import { createGameEffects } from './game-effects.ts';
import { createPieceMotion } from './piece-motion.ts';
import { transitionSounds, type SoundCue } from './game-sounds.ts';
import { gameDifficulty, type Action } from './game-rules.ts';
import { browserStorage, saveRun, newRunId } from './leaderboard.ts';
export function createCoopGame(playerIds:number[],seed:number,rows:number,sound:(cue:SoundCue)=>void,legacy=false){
 let state=$state(newCoop(playerIds,seed,rows,legacy)),selectionPending=$state(false),selectedBlockIndex=$state(0),recorded=false;
 const effects=createGameEffects(),motions=Array.from({length:MAX_ROOM_PLAYERS},()=>createPieceMotion());
 function update(next:typeof state,id?:number,action?:Action){
  const before=state;state=next;
  if(id!==undefined&&action&&before!==next){
   // The drop endpoint must account for other live pieces as well as settled tiles.
   const previous=coopProjection(before,id),after=coopProjection(next,id);
   motions[id].consume(previous,after,action,action==='drop'?coopGhostY(before,id):undefined);
  }
  const prior={...before.team,pieces:before.team.pieces},after={...state.team,pieces:state.team.pieces};
  if(action&&id!==undefined&&prior.pieces===after.pieces){for(const cue of transitionSounds(coopProjection(before,id),coopProjection(state,id),action))sound(cue);}
  else for(const cue of transitionSounds(prior,after))sound(cue);
  effects.consume(state.team.lastEvent);
  if(before.team.status!=='over'&&state.team.status==='over'){selectionPending=true;sound({kind:'lose'});}
 }
 return {
  get state(){return coopProjection(state,playerIds[0]);},
  playerState(id:number){return coopProjection(state,id);},
  get players(){const ghosts=coopGhosts(state);return state.players.map(p=>({playerId:p.id,state:coopProjection(state,p.id),waiting:p.waiting,ghostY:ghosts.get(p.id)!,rotation:motions[p.id].rotation}));},
  get effects(){return effects.items;},get drops(){return motions.flatMap(m=>m.drops);},
  get selectionPending(){return selectionPending;},get selectedBlockIndex(){return selectedBlockIndex;},
  selectBlock(index:number){if(selectionPending&&Number.isInteger(index)&&index>=0&&index<state.team.collection.shapes.length)selectedBlockIndex=index;},
  moveSelection(delta:number){const count=state.team.collection.shapes.length;if(count)this.selectBlock((selectedBlockIndex+delta+count)%count);},
  confirmSelection(){if(!selectionPending||recorded)return;const block=state.team.collection.shapes[selectedBlockIndex];if(!block)return;
   const run={mode:'coop' as const,rows:state.team.board.length,id:newRunId(),score:state.team.score,lines:state.team.lines,combo:state.team.bestCombo,level:gameDifficulty(state.team).level,recordedAt:Date.now(),block:{cells:block.cells.map(c=>({...c})),color:block.color}};
   try{saveRun(browserStorage(),run);recorded=true;selectionPending=false;}catch{/* Keep the choice open for another attempt. */}
  },
  act(id:number,action:Action){update(coopAct(state,id,action),id,action);},
  tick(elapsed:number){if(state.team.status==='running'){effects.tick(elapsed);motions.forEach(m=>m.tick(elapsed));}update(coopAdvance(state,elapsed));},
  pause(){if(state.team.status==='running')update({...state,team:{...state.team,status:'paused'}});},
  togglePause(){if(state.team.status!=='over')update({...state,team:{...state.team,status:state.team.status==='paused'?'running':'paused'}});},
  restart(){if(selectionPending)return;state=newCoop(playerIds,seed,rows,legacy);recorded=false;selectedBlockIndex=0;effects.clear();motions.forEach(m=>m.clear());sound({kind:'start'});}
 };
}
