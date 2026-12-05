import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, difficulty, act, fits, receiveAttack, previewQueue, attackSize, versusPieceAt, WIDTH, HEIGHT } from '../src/lib/services/game-rules.ts';
import { createGameEffects, clearTitle } from '../src/lib/services/game-effects.ts';
import { effectShake } from '../src/lib/services/canvas-effects.ts';
import { createVersusSession } from '../src/lib/services/versus-session.ts';
const empty=()=>Array.from({length:HEIGHT},()=>Array(WIDTH).fill(''));
const square={cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}],color:'mint',x:4,y:0};
function setup(state,rows=2){const board=empty();for(let y=HEIGHT-rows;y<HEIGHT;y++)board[y]=Array.from({length:WIDTH},(_,x)=>x===4||x===5?'':'blue');return {...state,board,active:square};}

test('experience doubles without changing score or gravity: level two starts at five cleared rows',()=>{
 assert.equal(difficulty(4).level,1);assert.equal(difficulty(4).experience,8);assert.equal(difficulty(4).progress,.8);
 assert.equal(difficulty(5).level,2);assert.equal(difficulty(5).remaining,5);assert.equal(difficulty(5).progress,0);
});
test('combo counts cumulative cleared rows and exposes multi-clear/level-up events separately',()=>{
 let state=forceDrop(setup(newGame(()=>.5)),()=>.5);
 assert.equal(state.combo,2);assert.equal(state.chain,1);assert.equal(state.lastEvent.count,2);assert.equal(state.lastEvent.rows[0].y,18);assert.equal(state.lastEvent.scoreGain,400);
 state=forceDrop(setup(state),()=>.5);assert.equal(state.combo,4);assert.equal(state.chain,2);assert.equal(state.lastEvent.scoreGain,600);
 state=forceDrop(setup(state),()=>.5);assert.equal(state.lastEvent.levelBefore,2);assert.equal(state.lastEvent.levelAfter,3);assert.equal(state.combo,6);
 state=forceDrop({...state,board:empty(),active:square},()=>.5);assert.equal(state.combo,0);assert.equal(state.chain,0);assert.equal(state.bestCombo,6);
});
test('effects consume each clear once, expire, reset on restart and honor reduced motion',()=>{
 const state=forceDrop(setup(newGame(()=>.5)),()=>.5),fx=createGameEffects();fx.consume(state.lastEvent);fx.consume(state.lastEvent);assert.equal(fx.items.length,1);
 fx.tick(100);assert.notDeepEqual(effectShake(fx.items,false),{x:0,y:0});assert.deepEqual(effectShake(fx.items,true),{x:0,y:0});
 fx.tick(2000);assert.equal(fx.items.length,0);fx.consume(state.lastEvent);assert.equal(fx.items.length,0);
 fx.clear();fx.consume(state.lastEvent);assert.equal(fx.items.length,1);assert.equal(clearTitle(2),'DOUBLE');assert.equal(clearTitle(3),'TRIPLE');assert.equal(clearTitle(4),'QUAD');
});
test('a seeded versus sequence stays identical at equal experience despite injected garbage',()=>{
 let a=newGame({mode:'versus',seed:123456}),b=newGame({mode:'versus',seed:123456});
 assert.deepEqual(a.active,b.active);assert.deepEqual(a.next,b.next);
 for(let i=0;i<80;i++){
  const beforeIndex=b.nextBaseIndex;
  b=receiveAttack(b,5+i%16,900+i);assert.equal(b.nextBaseIndex,beforeIndex);assert.ok(previewQueue(b)[0].garbage);
  b=forceDrop({...b,board:empty()});assert.ok(b.active.garbage);
  b=forceDrop({...b,board:empty()});
  a=forceDrop({...a,board:empty()});
  assert.deepEqual(a.active,b.active);assert.deepEqual(a.next,b.next);assert.equal(a.nextBaseIndex,b.nextBaseIndex);
 }
 assert.notDeepEqual(Array.from({length:20},(_,i)=>versusPieceAt(123,i)),Array.from({length:20},(_,i)=>versusPieceAt(456,i)));
});
test('garbage preserves base previews, order and hold identity and remains board-sized',()=>{
 const base=newGame({mode:'versus',seed:42}),state=receiveAttack(receiveAttack(base,20,7),6,8);
 assert.deepEqual(state.next,base.next);assert.equal(state.incoming[0].cells.length,20);assert.equal(state.incoming[1].cells.length,6);
 for(const shape of state.incoming){assert.ok(Math.max(...shape.cells.map(c=>c.x))<WIDTH);assert.ok(Math.max(...shape.cells.map(c=>c.y))<WIDTH);assert.equal(new Set(shape.cells.map(c=>`${c.x},${c.y}`)).size,shape.cells.length);}
 let held=act(state,'hold');assert.ok(held.active.garbage);held=forceDrop({...held,board:empty()});held=act(held,'hold');assert.ok(held.held.garbage);
 assert.throws(()=>receiveAttack(base,100,1),RangeError);
});
test('attack size reacts to both multi-clears and line streaks, with first singles exempt',()=>{
 assert.equal(attackSize(1,1),0);assert.equal(attackSize(2,2),5);assert.equal(attackSize(4,4),9);assert.equal(attackSize(2,6),9);assert.equal(attackSize(1,9),11);assert.equal(attackSize(4,50),20);
});
test('host versus coordinator dispatches one attack after a streak ends without shifting base order',()=>{
 const match=createVersusSession(2,123);
 Object.assign(match.states[0],setup(match.states[0]));const before=match.states[1].next;
 match.forceDrop(0);assert.deepEqual(match.drainAttacks(),[]);match.forceDrop(0);const deliveries=match.drainAttacks();assert.equal(deliveries.length,1);assert.equal(deliveries[0].to,1);assert.equal(deliveries[0].cells,5);assert.equal(match.states[1].incoming.length,1);assert.deepEqual(match.states[1].next,before);
 match.tick(16);assert.equal(match.drainAttacks().length,0);
});

test('a giant garbage piece can wall-kick into a full-width rotation',()=>{
 const cells=Array.from({length:20},(_,i)=>({x:i%2,y:Math.floor(i/2)}));
 const state={...newGame(()=>.5),active:{cells,spawnCells:cells,color:'garbage',garbage:true,x:4,y:10}};
 const rotated=act(state,'rotate');assert.ok(fits(rotated.board,rotated.active));assert.equal(Math.max(...rotated.active.cells.map(c=>c.x)),9);assert.equal(rotated.active.x,0);
});
