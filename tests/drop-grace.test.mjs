import test from 'node:test';import assert from 'node:assert/strict';
import {newGame,act,advance,ghostY,forceDrop,receiveAttack,LOCK_MS} from '../src/lib/services/game-rules.ts';
import {newCoop,coopAct,coopAdvance,coopGhostY} from '../src/lib/services/coop-rules.ts';
import {forcePlayerDrop} from '../src/lib/services/drop-control.ts';
import {createVersusMatch} from '../src/lib/services/computer-match.ts';
import {transitionSounds} from '../src/lib/services/game-sounds.ts';
const square={cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}],color:'mint',x:4,y:0};
function prepared(mode='single',legacy=false){const state=newGame({mode,seed:42,legacy});for(let y=18;y<20;y++)state.board[y]=Array.from({length:10},(_,x)=>x===4||x===5?'':'blue');return {...state,active:square};}
test('first fast drop reaches the ghost but only locks and clears after the grace period',()=>{
 for(const mode of ['single','versus'])for(const legacy of [false,true]){
  const before=prepared(mode,legacy),snapshot=structuredClone(before),landed=act(before,'drop');assert.deepEqual(before,snapshot);
  assert.equal(landed.active.y,ghostY(before));assert.equal(landed.pieces,0);assert.equal(landed.lines,0);assert.equal(landed.lastEvent,null);assert.equal(landed.dropPending,true);assert.deepEqual(landed.board,before.board);
  const waiting=advance(landed,LOCK_MS-1);assert.equal(waiting.pieces,0);const locked=advance(waiting,1);assert.equal(locked.pieces,1);assert.equal(locked.lines,2);assert.equal(locked.dropPending,false);
 }
});
test('rotation and movement after fast drop remain live and reset the same bounded timer',()=>{
 let state=newGame({seed:2});state.active={...square,cells:[{x:1,y:0},{x:0,y:1},{x:1,y:1},{x:2,y:1}]};state=advance(act(state,'drop'),400);
 const rotated=act(state,'rotate');assert.equal(rotated.pieces,0);assert.equal(rotated.lockMs,0);assert.equal(rotated.lockResets,1);assert.notDeepEqual(rotated.active.cells,state.active.cells);
 const moved=act(rotated,'left');assert.equal(moved.pieces,0);assert.equal(moved.active.x,rotated.active.x-1);assert.equal(advance(moved,LOCK_MS).pieces,1);
 state=act(newGame({seed:4}),'drop');for(let i=0;i<12;i++){state=advance(state,20);state=act(state,i%2?'right':'left');}assert.equal(state.lockResets,12);
 state=advance(state,400);const exhausted=act(state,'left');assert.equal(exhausted.lockMs,state.lockMs);assert.equal(advance(exhausted,50).pieces,1);
});
test('a separate second drop press confirms exactly one piece and clears per-piece drop metadata',()=>{
 const before=newGame({seed:9}),landed=act(before,'drop'),confirmed=act(landed,'drop');assert.equal(confirmed.pieces,1);assert.equal(confirmed.score,landed.score);assert.equal(confirmed.dropPending,false);assert.equal(confirmed.dropDepth,undefined);
 const next=act(confirmed,'drop');assert.equal(next.pieces,1);assert.equal(next.dropPending,true);
 const held=act(landed,'hold');assert.equal(held.dropPending,false);assert.equal(held.dropDepth,undefined);assert.equal(act(held,'drop').pieces,0);
});
test('dropping again after lifting a piece neither farms depth points nor refreshes the grace budget',()=>{
 const first=advance(act(newGame({seed:9}),'drop'),380),lifted={...first,active:{...first.active,y:first.active.y-1}},again=act(lifted,'drop');assert.equal(again.score,first.score);assert.equal(again.lockMs,first.lockMs);assert.equal(advance(again,70).pieces,1);
 const paused={...first,status:'paused'};assert.equal(act(paused,'drop'),paused);assert.equal(advance(paused,1000),paused);
});
test('landing sounds and attack releases wait for fixation, while forced commits bypass the grace',()=>{
 const before=prepared('versus'),landed=act(before,'drop');assert.deepEqual(transitionSounds(before,landed,'drop'),[]);assert.equal(landed.attackEvent,null);
 const locked=act(landed,'drop');assert.equal(transitionSounds(landed,locked,'drop').filter(c=>c.kind==='land').length,1);
 assert.equal(forceDrop(newGame({seed:42})).pieces,1);
 for(const pending of [false,true]){let state=newGame({seed:1});if(pending)state=act(state,'drop');const player={get state(){return state;},act(action){state=act(state,action);}};forcePlayerDrop(player);assert.equal(state.pieces,1);assert.equal(state.dropPending,false);}
 let state=prepared('versus');state=forceDrop(state);const streak=act(state,'drop');assert.equal(streak.attackEvent,null);const ended=act(streak,'drop');assert.ok(ended.attackEvent);
});
test('VS countdown commits one pending piece immediately instead of granting another grace period',()=>{
 const player=state=>({state,act(action){this.state=act(this.state,action);},forceDrop(){this.state=forceDrop(this.state);},receive(){},adjustExperience(){},end(){}});
 let state=newGame({mode:'versus',seed:1});state=receiveAttack(receiveAttack(state,6,2,1),8,3,1);const p=player(act(state,'drop')),other=player(newGame({mode:'versus',seed:1})),match=createVersusMatch([p,other],1);
 match.tick(3000);assert.equal(p.state.pieces,1);assert.equal(p.state.active.garbage,true);assert.equal(p.state.incoming.length,1);assert.equal(p.state.dropPending,false);
});
test('co-op permits post-drop adjustment and confirmation without fixing on another live controller',()=>{
 let state=newCoop([0,1],8),landed=coopAct(state,0,'drop');assert.equal(landed.team.pieces,0);assert.equal(landed.players[0].game.active.y,coopGhostY(state,0));
 let moved=coopAct(landed,0,'left');assert.equal(moved.team.pieces,0);assert.equal(coopAct(moved,0,'drop').team.pieces,1);
 assert.equal(coopAdvance(landed,LOCK_MS).team.pieces,1);
 state=newCoop([0,1],8);state.players[0].game.active={...square,x:4,y:3};state.players[1].game.active={...square,x:4,y:10};landed=coopAct(state,0,'drop');assert.equal(landed.players[0].game.active.y,8);
 const twice=coopAct(landed,0,'drop');assert.equal(twice.team.pieces,0);assert.equal(coopAdvance(twice,500).team.pieces,0);assert.ok(twice.team.board.every(row=>row.every(c=>!c)));
});
