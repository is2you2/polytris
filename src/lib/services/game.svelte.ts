import { act, advance, newGame, type Action } from './game-rules.js';

export function createGame() {
 let state = $state(newGame(() => .5));
 let bestScore = $state(0);
 function record() {
  if (state.score <= bestScore) return;
  bestScore = state.score;
  try { localStorage.setItem('polytris-best-score', String(bestScore)); } catch { /* Session record remains available. */ }
 }
 return {
  get state() { return state; },
  get bestScore() { return bestScore; },
  loadRecord() {
   try { const saved = Number(localStorage.getItem('polytris-best-score')); if (Number.isFinite(saved) && saved > 0) bestScore = saved; } catch { /* Use the session record. */ }
  },
  act(action: Action) { state = act(state, action); record(); },
  tick(elapsed: number) { state = advance(state, elapsed); if (state.status === 'over') record(); },
  pause() { if (state.status === 'running') state = { ...state, status: 'paused' }; },
  togglePause() { if (state.status !== 'over') state = { ...state, status: state.status === 'paused' ? 'running' : 'paused' }; },
  restart() { record(); state = newGame(); },
  saveRecord: record
 };
}
