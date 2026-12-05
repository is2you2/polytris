import { act, advance, newGame, forceDrop, type Action, type GameOptions, gameDifficulty, adjustExperience, receiveAttack } from './game-rules.js';

import { browserStorage, saveRun, newRunId, steamBridge, submitSteamRun } from './leaderboard.ts';
import { createAttackEffects } from './attack-effects.ts';
import { createGameEffects } from './game-effects.ts';
import { transitionSounds, type SoundCue } from './game-sounds.ts';
import { createPieceMotion } from './piece-motion.ts';

export function createGame(options?:GameOptions,recordRuns=true,sound?:(cue:SoundCue)=>void) {
 let state = $state(newGame(options??(()=>.5)));
 const effects=createGameEffects();
 const motion=createPieceMotion();
 const attacks=createAttackEffects();
 let bestScore = $state(0);
 let recorded=false;
 let selectionPending=$state(false);
 let selectedBlockIndex=$state(0);
 let runId='';
 let leaderboardStatus=$state<'idle'|'saved'|'uploaded'|'upload-failed'>('idle');
 function feedback(before:typeof state,action?:Action){
  const oldAttack=attacks.current?.id;attacks.consume(before,state);
  for(const cue of transitionSounds(before,state,action))sound?.(cue);
  if(attacks.current&&attacks.current.id!==oldAttack)sound?.({kind:'attack'});
 }
 function finishRun(){
  if(recorded||!recordRuns||state.status!=='over'||state.mode==='coop')return;
  selectionPending=true;
 }
 function confirmSelection(){
  if(!selectionPending||recorded)return;
  const block=state.collection.shapes[selectedBlockIndex];
  if(!block)return;
  recorded=true;selectionPending=false;
  if(!runId)runId=newRunId();
  const run={mode:state.mode,rows:state.board.length,id:runId,score:state.score,lines:state.lines,combo:state.bestCombo,level:gameDifficulty(state).level,recordedAt:Date.now(),block:{cells:block.cells.map(cell=>({...cell})),color:block.color}};
  try{saveRun(browserStorage(),run);leaderboardStatus='saved';}catch{leaderboardStatus='upload-failed';return;}
  const bridge=steamBridge();
  if(bridge&&state.mode==='single')void submitSteamRun(bridge,run).then(()=>{if(runId===run.id)leaderboardStatus='uploaded';}).catch(()=>{if(runId===run.id)leaderboardStatus='upload-failed';});
 }
 function selectBlock(index:number){
  if(!selectionPending||!Number.isInteger(index)||index<0||index>=state.collection.shapes.length)return;
  selectedBlockIndex=index;
 }
 function record() {
  if (!recordRuns||state.mode!=='single'||state.score <= bestScore) return;
  bestScore = state.score;
  try { browserStorage()?.setItem('polytris-best-score', String(bestScore)); } catch { /* Session record remains available. */ }
 }
 function control(action:Action,immediate=false){const before=state;state=immediate?forceDrop(state):act(state,action);motion.consume(before,state,action);feedback(before,action);effects.consume(state.lastEvent);record();finishRun();}
 return {
  get state() { return state; },
  receive(cells:number,seed:number,from?:number,experience=0){state=receiveAttack(state,cells,seed,from,experience);},
  adjustExperience(delta:number){state=adjustExperience(state,delta);},
  end(){const before=state;state={...state,status:'over'};feedback(before);record();finishRun();},
  get effects(){return effects.items;},
  get attack(){return attacks.current;},
  get rotation(){return motion.rotation;},
  get drops(){return motion.drops;},
  get leaderboardStatus(){return leaderboardStatus;},
  get selectionPending(){return selectionPending;},
  get selectedBlockIndex(){return selectedBlockIndex;},
  selectBlock,
  moveSelection(direction:number){const count=state.collection.shapes.length;if(selectionPending&&count)selectBlock((selectedBlockIndex+direction+count)%count);},
  confirmSelection,
  discardRecord(){recorded=true;selectionPending=false;},
  get bestScore() { return bestScore; },
  loadRecord() {
   try { const saved = Number(browserStorage()?.getItem('polytris-best-score')); if (Number.isFinite(saved) && saved > 0) bestScore = saved; } catch { /* Use the session record. */ }
  },
  act(action:Action){control(action);},
  forceDrop(){control('drop',true);},
  tick(elapsed: number) { if(state.status==='running'){effects.tick(elapsed);motion.tick(elapsed);attacks.tick(elapsed);} const before=state;state = advance(state, elapsed);feedback(before); effects.consume(state.lastEvent); if (state.status === 'over') {record();finishRun();} },
  pause() { const before=state;if (state.status === 'running') state = { ...state, status: 'paused' };feedback(before); },
  togglePause() { const before=state;if (state.status !== 'over') state = { ...state, status: state.status === 'paused' ? 'running' : 'paused' };feedback(before); },
  restart() { if(state.status==='over'&&!recorded&&state.mode==='single')return;record();recorded=false;selectionPending=false;selectedBlockIndex=0;leaderboardStatus='idle';runId=newRunId(); state = newGame(options??Math.random); effects.clear(); motion.clear(); attacks.clear();sound?.({kind:'start'}); },
  saveRecord: record
 };
}
