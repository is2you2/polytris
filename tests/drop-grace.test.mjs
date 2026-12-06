import test from 'node:test';import assert from 'node:assert/strict';
import {newGame,act,advance,ghostY,receiveAttack,LOCK_MS} from '../src/lib/services/game-rules.ts';
import {newCoop,coopAct,coopAdvance,coopGhostY} from '../src/lib/services/coop-rules.ts';
import {forcePlayerDrop} from '../src/lib/services/drop-control.ts';
import {createVersusMatch} from '../src/lib/services/computer-match.ts';
import {transitionSounds} from '../src/lib/services/game-sounds.ts';
const square={cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}],color:'mint',x:4,y:0};
function prepared(mode='single',legacy=false){const state=newGame({mode,seed:42,legacy});for(let y=18;y<20;y++)state.board[y]=Array.from({length:10},(_,x)=>x===4||x===5?'':'blue');return {...state,active:square};}
function softLand(state){for(let n=0;n<40;n++){const next=act(state,'down');if(next===state)return state;state=next;}throw Error('Piece did not reach ground');}
function coopSoftLand(state,id){for(let n=0;n<40;n++){const next=coopAct(state,id,'down');if(next===state)return state;state=next;}throw Error('Co-op piece did not reach ground');}
test('hard drop immediately fixes and clears on the first press in both rule sets and solo/VS',()=>{
 for(const mode of ['single','versus'])for(const legacy of [false,true]){
  const before=prepared(mode,legacy),snapshot=structuredClone(before),placed=act(before,'drop');assert.deepEqual(before,snapshot);
  assert.equal(placed.pieces,1);assert.equal(placed.lines,2);assert.equal(placed.lastClear,2);assert.notEqual(placed.lastEvent,null);assert.equal(placed.active.y,0);
  assert.equal(transitionSounds(before,placed,'drop').filter(c=>c.kind==='land').length,1);
 }
});
test('soft drop preserves the live piece and full lock delay; blocked downward repeats never force fixation',()=>{
 for(const mode of ['single','versus'])for(const legacy of [false,true]){
  const before=prepared(mode,legacy),landed=softLand(before);assert.equal(landed.active.y,ghostY(before));assert.equal(landed.pieces,0);assert.equal(landed.lines,0);assert.deepEqual(landed.board,before.board);
  for(let i=0;i<20;i++)assert.equal(act(landed,'down'),landed);
  const waiting=advance(landed,LOCK_MS-1);assert.equal(waiting.pieces,0);const locked=advance(waiting,1);assert.equal(locked.pieces,1);assert.equal(locked.lines,2);
 }
});
test('soft-landed T pieces can rotate and slide before fixation, with bounded timer resets',()=>{
 let state=newGame({seed:2});state.active={...square,cells:[{x:1,y:0},{x:0,y:1},{x:1,y:1},{x:2,y:1}]};state=advance(softLand(state),400);
 const rotated=act(state,'rotate');assert.equal(rotated.pieces,0);assert.equal(rotated.lockMs,0);assert.equal(rotated.lockResets,1);assert.notDeepEqual(rotated.active.cells,state.active.cells);
 const moved=act(rotated,'left');assert.equal(moved.pieces,0);assert.equal(moved.active.x,rotated.active.x-1);assert.equal(advance(moved,LOCK_MS).pieces,1);
 state=softLand(newGame({seed:4}));for(let i=0;i<12;i++){state=advance(state,20);state=act(state,i%2?'right':'left');}assert.equal(state.lockResets,12);
 state=advance(state,400);const exhausted=act(state,'left');assert.equal(exhausted.lockMs,state.lockMs);assert.equal(advance(exhausted,50).pieces,1);
});
test('hard drop confirms a soft-landed piece immediately, including while paused/ended input stays inert',()=>{
 const soft=advance(softLand(prepared()),400),placed=act(soft,'drop');assert.equal(placed.pieces,1);assert.equal(placed.lines,2);assert.equal(placed.score,soft.score+400);
 for(const status of ['paused','over']){const stopped={...soft,status};assert.equal(act(stopped,'drop'),stopped);assert.equal(act(stopped,'down'),stopped);assert.equal(advance(stopped,1000),stopped);}
});
test('CPU and forced-drop adapters commit one piece without sending a second input to the next piece',()=>{
 for(const onGround of [false,true]){let state=newGame({seed:1}),calls=0;if(onGround)state=softLand(state);const player={get state(){return state;},act(action){calls++;state=act(state,action);}};forcePlayerDrop(player);assert.equal(state.pieces,1);assert.equal(state.active.y,0);assert.equal(calls,1);}
});
test('VS pressure still immediately fixes a soft-landed piece and advances the attack queue',()=>{
 const player=state=>({state,act(action){this.state=act(this.state,action);},receive(){},adjustExperience(){},end(){}});
 let state=newGame({mode:'versus',seed:1});state=receiveAttack(receiveAttack(state,6,2,1),8,3,1);const p=player(softLand(state)),other=player(newGame({mode:'versus',seed:1})),match=createVersusMatch([p,other],1);
 match.tick(3000);assert.equal(p.state.pieces,1);assert.equal(p.state.active.garbage,true);assert.equal(p.state.incoming.length,1);
});
test('co-op hard drop immediately fixes on settled ground, while soft drop allows adjustment',()=>{
 const state=newCoop([0,1],8),expectedY=coopGhostY(state,0),hard=coopAct(state,0,'drop');assert.equal(hard.team.pieces,1);
 const landed=coopSoftLand(state,0);assert.equal(landed.team.pieces,0);assert.equal(landed.players[0].game.active.y,expectedY);
 const moved=coopAct(landed,0,'left');assert.equal(moved.team.pieces,0);assert.equal(coopAct(moved,0,'drop').team.pieces,1);assert.equal(coopAdvance(landed,LOCK_MS).team.pieces,1);
 const rotated=coopAct(landed,0,'rotate');assert.equal(rotated.team.pieces,0);
});
test('co-op neither hard nor soft drop can cement a piece on another live controller',()=>{
 const state=newCoop([0,1],8);state.players[0].game.active={...square,x:4,y:3};state.players[1].game.active={...square,x:4,y:10};
 for(const landed of [coopAct(state,0,'drop'),coopSoftLand(state,0)]){assert.equal(landed.players[0].game.active.y,8);assert.equal(landed.team.pieces,0);assert.equal(coopAct(landed,0,'drop').team.pieces,0);assert.equal(coopAdvance(landed,500).team.pieces,0);assert.ok(landed.team.board.every(row=>row.every(c=>!c)));}
});
