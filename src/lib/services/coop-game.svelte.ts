import {MAX_ROOM_PLAYERS} from './multiplayer-limits.ts';
import { newCoop, coopAct, coopAdvance, coopProjection, coopGhostY,coopGhosts } from './coop-rules.ts';
import {createAttackEffects} from './attack-effects.ts';
import { createGameEffects } from './game-effects.ts';
import { createPieceMotion } from './piece-motion.ts';
import { transitionSounds, type SoundCue } from './game-sounds.ts';
import { gameDifficulty,receiveAttack,adjustExperience,type Action } from './game-rules.ts';
import { browserStorage, saveRun, newRunId } from './leaderboard.ts';
export function createCoopGame(playerIds:number[],seed:number,rows:number,sound:(cue:SoundCue)=>void,legacy=false,mode:'coop'|'versus'='coop'){
 let state=$state(newCoop(playerIds,seed,rows,legacy,mode)),selectionPending=$state(false),selectedBlockIndex=$state(0),recorded=false;
 const effects=createGameEffects(),attacks=Array.from({length:MAX_ROOM_PLAYERS},()=>createAttackEffects()),motions=Array.from({length:MAX_ROOM_PLAYERS},()=>createPieceMotion());
 function update(next:typeof state,id?:number,action?:Action){
  const before=state;state=next;
  if(mode==='versus'){const prior=new Map(before.players.map(p=>[p.id,p.game]));for(const player of next.players){const previousGame=prior.get(player.id)!;if(previousGame.pieces===player.game.pieces&&previousGame.holdUsed===player.game.holdUsed)continue;const previous=coopProjection(before,player.id),after=coopProjection(next,player.id),old=attacks[player.id].current?.id;attacks[player.id].consume(previous,after);if(attacks[player.id].current&&attacks[player.id].current?.id!==old)sound({kind:'attack'});}}

  if(id!==undefined&&action&&before!==next){
   // The drop endpoint must account for other live pieces as well as settled tiles.
   const previous=coopProjection(before,id),after=coopProjection(next,id);

   motions[id].consume(previous,after,action,action==='drop'?coopGhostY(before,id):undefined);
  }
  const prior={...before.team,pieces:before.team.pieces},after={...state.team,pieces:state.team.pieces};
  if(action&&id!==undefined&&prior.pieces===after.pieces){for(const cue of transitionSounds(coopProjection(before,id),coopProjection(state,id),action))sound(cue);}
  else for(const cue of transitionSounds(prior,after))sound(cue);
  effects.consume(state.team.lastEvent);
  if(before.team.status!=='over'&&state.team.status==='over'){selectionPending=!recorded;if(mode==='coop')sound({kind:'lose'});}
 }
 return {
  get teamState(){return state.team;},
  get playerIds(){return playerIds;},
  get state(){return coopProjection(state,playerIds[0]);},
  playerState(id:number){return coopProjection(state,id);},
  get players(){const ghosts=coopGhosts(state);return state.players.map(p=>({playerId:p.id,state:coopProjection(state,p.id),waiting:p.waiting,ghostY:ghosts.get(p.id)!,rotation:motions[p.id].rotation,attack:attacks[p.id].current}));},
  get effects(){return effects.items;},get drops(){return motions.flatMap(m=>m.drops);},
  get selectionPending(){return selectionPending;},get selectedBlockIndex(){return selectedBlockIndex;},
  selectBlock(index:number){if(selectionPending&&Number.isInteger(index)&&index>=0&&index<state.team.collection.shapes.length)selectedBlockIndex=index;},
  moveSelection(delta:number){const count=state.team.collection.shapes.length;if(count)this.selectBlock((selectedBlockIndex+delta+count)%count);},
  confirmSelection(){if(!selectionPending||recorded)return;const block=state.team.collection.shapes[selectedBlockIndex];if(!block)return;
   const run={mode,rows:state.team.board.length,id:newRunId(),score:state.team.score,lines:state.team.lines,combo:state.team.bestCombo,level:gameDifficulty(state.team).level,recordedAt:Date.now(),block:{cells:block.cells.map(c=>({...c})),color:block.color}};
   try{saveRun(browserStorage(),run);recorded=true;selectionPending=false;}catch{/* Keep the choice open for another attempt. */}
  },
  discardRecord(){recorded=true;selectionPending=false;},
  receive(cells:number,seed:number,from?:number,experience=0){update({...state,team:receiveAttack(state.team,cells,seed,from,experience)});},
  adjustExperience(delta:number){update({...state,team:adjustExperience(state.team,delta)});},
  end(){if(state.team.status!=='over')update({...state,team:{...state.team,status:'over'}});},
  forceDrop(){const ghosts=coopGhosts(state),player=state.players.filter(p=>!p.waiting).sort((a,b)=>ghosts.get(b.id)!-ghosts.get(a.id)!)[0];if(player)this.act(player.id,'drop');},
  act(id:number,action:Action){update(coopAct(state,id,action),id,action);},
  tick(elapsed:number){if(state.team.status==='running'){effects.tick(elapsed);motions.forEach(m=>m.tick(elapsed));attacks.forEach(a=>a.tick(elapsed));}update(coopAdvance(state,elapsed));},
  pause(){if(state.team.status==='running')update({...state,team:{...state.team,status:'paused'}});},
  togglePause(){if(state.team.status!=='over')update({...state,team:{...state.team,status:state.team.status==='paused'?'running':'paused'}});},
  restart(){if(selectionPending)return;state=newCoop(playerIds,seed,rows,legacy,mode);recorded=false;selectedBlockIndex=0;effects.clear();motions.forEach(m=>m.clear());attacks.forEach(a=>a.clear());sound({kind:'start'});}
 };
}
