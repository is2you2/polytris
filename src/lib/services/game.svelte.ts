import { act, advance, newGame, type Action, type GameOptions, difficulty, receiveAttack } from './game-rules.js';

import { browserStorage, saveRun, newRunId, steamBridge, submitSteamRun } from './leaderboard.ts';
import { createAttackEffects } from './attack-effects.ts';
import { createGameEffects } from './game-effects.ts';
import { createPieceMotion } from './piece-motion.ts';

export function createGame(options?:GameOptions,recordRuns=true) {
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
  const run={mode:state.mode,rows:state.board.length,id:runId,score:state.score,lines:state.lines,combo:state.bestCombo,level:difficulty(state.lines,state.mode).level,recordedAt:Date.now(),block:{cells:block.cells.map(cell=>({...cell})),color:block.color}};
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
  try { localStorage.setItem('polytris-best-score', String(bestScore)); } catch { /* Session record remains available. */ }
 }
 return {
  get state() { return state; },
  receive(cells:number,seed:number,from?:number){state=receiveAttack(state,cells,seed,from);},
  end(){state={...state,status:'over'};record();finishRun();},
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
  get bestScore() { return bestScore; },
  loadRecord() {
   try { const saved = Number(localStorage.getItem('polytris-best-score')); if (Number.isFinite(saved) && saved > 0) bestScore = saved; } catch { /* Use the session record. */ }
  },
  act(action: Action) { const before=state;state = act(state, action);motion.consume(before,state,action);attacks.consume(before,state); effects.consume(state.lastEvent); record(); finishRun(); },
  tick(elapsed: number) { if(state.status==='running'){effects.tick(elapsed);motion.tick(elapsed);attacks.tick(elapsed);} const before=state;state = advance(state, elapsed);attacks.consume(before,state); effects.consume(state.lastEvent); if (state.status === 'over') {record();finishRun();} },
  pause() { if (state.status === 'running') state = { ...state, status: 'paused' }; },
  togglePause() { if (state.status !== 'over') state = { ...state, status: state.status === 'paused' ? 'running' : 'paused' }; },
  restart() { if(state.status==='over'&&!recorded&&state.mode==='single')return;record();recorded=false;selectionPending=false;selectedBlockIndex=0;leaderboardStatus='idle';runId=newRunId(); state = newGame(options??Math.random); effects.clear(); motion.clear(); attacks.clear(); },
  saveRecord: record
 };
}
