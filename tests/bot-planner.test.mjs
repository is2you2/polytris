import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { planBot } from '../src/lib/services/bot-planner.ts';
import { act, newGame, fits } from '../src/lib/services/game-rules.ts';
import { botCases } from '../scripts/bot-benchmark-fixtures.mjs';

test('bot plans replay legally for standard and giant polyominoes without changing the input state',()=>{
 for(const sample of botCases().filter(s=>s.variant===0))for(const level of ['easy','normal','hard']){
  const snapshot=structuredClone(sample.state),plan=planBot(sample.state,level);assert.ok(plan);
  let replay=sample.state;
  for(const action of plan.actions){const previous=replay;replay=action==='drop'?forceDrop(replay,()=>.5):act(replay,action,()=>.5);assert.notEqual(replay,previous);if(action!=='drop')assert.ok(fits(replay.board,replay.active));}
  assert.equal(replay.pieces,1);assert.deepEqual(sample.state,snapshot);assert.equal(plan.truncated,false);
 }
});
test('bot recognizes a six-line clear with a long piece',()=>{
 const state=newGame({mode:'versus',seed:1});
 for(let y=14;y<20;y++)state.board[y]=Array.from({length:10},(_,x)=>x===4?'':'blue');
 state.active={color:'mint',cells:Array.from({length:6},(_,y)=>({x:0,y})),x:4,y:0};
 const plan=planBot(state,'normal');assert.ok(plan);
 const after=plan.actions.reduce((s,a)=>a==='drop'?forceDrop(s,()=>.5):act(s,a,()=>.5),state);
 assert.equal(after.lastClear,6);
});
test('planner is deterministic, obeys its node budget, and ignores ended games',()=>{
 const state=newGame({mode:'versus',seed:42});
 assert.deepEqual(planBot(state),planBot(state));
 const limited=planBot(state,'normal',8);assert.ok(limited.nodes<=8);assert.equal(limited.truncated,true);
 assert.equal(planBot({...state,status:'over'}),null);assert.throws(()=>planBot(state,'normal',0),RangeError);
});
