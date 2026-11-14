import { act, advance, newGame, type Action, type GameOptions } from './game-rules.js';

import { createGameEffects } from './game-effects.ts';

export function createGame(options?:GameOptions) {
 let state = $state(newGame(options??(()=>.5)));
 const effects=createGameEffects();
 let bestScore = $state(0);
 function record() {
  if (state.score <= bestScore) return;
  bestScore = state.score;
  try { localStorage.setItem('polytris-best-score', String(bestScore)); } catch { /* Session record remains available. */ }
 }
 return {
  get state() { return state; },
  get effects(){return effects.items;},
  get bestScore() { return bestScore; },
  loadRecord() {
   try { const saved = Number(localStorage.getItem('polytris-best-score')); if (Number.isFinite(saved) && saved > 0) bestScore = saved; } catch { /* Use the session record. */ }
  },
  act(action: Action) { state = act(state, action); effects.consume(state.lastEvent); record(); },
  tick(elapsed: number) { if(state.status==='running')effects.tick(elapsed); state = advance(state, elapsed); effects.consume(state.lastEvent); if (state.status === 'over') record(); },
  pause() { if (state.status === 'running') state = { ...state, status: 'paused' }; },
  togglePause() { if (state.status !== 'over') state = { ...state, status: state.status === 'paused' ? 'running' : 'paused' }; },
  restart() { record(); state = newGame(options??Math.random); effects.clear(); },
  saveRecord: record
 };
}
