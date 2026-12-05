import test from 'node:test';import assert from 'node:assert/strict';
import {newGame,draw,act,advance,fallInterval,gameDifficulty,receiveAttack,versusPieceAt,FALL_MS} from '../src/lib/services/game-rules.ts';
import {newCoop,coopAdvance,coopAct} from '../src/lib/services/coop-rules.ts';
import {seededRandom} from '../src/lib/services/game-random.ts';
import {createTouchClickGuard} from '../src/lib/services/touch-click.ts';
test('legacy keeps normal pieces at four cells across high levels, holds and all game modes',()=>{
 for(const mode of ['single','versus','coop']){
  let s={...newGame({mode,seed:10,legacy:true}),lines:200};const random=seededRandom(20);
  for(let i=0;i<100;i++){assert.equal(s.active.cells.length,4);assert.ok(s.next.every(shape=>shape.cells.length===4));s={...s,board:s.board.map(row=>row.map(()=>''))};s=act(s,i%3===0?'hold':'drop',random);assert.equal(s.status,'running');}
  assert.equal(gameDifficulty(s).maxCells,4);assert.equal(gameDifficulty(s).complexChance,0);
 }
 assert.equal(draw(200,[],()=>0,'single').shape.cells.length,12);
 for(let i=0;i<100;i++)assert.equal(versusPieceAt(17,i,1000,true).cells.length,4);
});
test('legacy gravity increases with effective level and remains bounded; normal gravity is unchanged',()=>{
 const base=newGame({legacy:true,seed:1}),high={...base,lines:50};assert.equal(fallInterval(base),FALL_MS);assert.ok(fallInterval(high)<fallInterval(base));assert.equal(fallInterval({...high,lines:100000}),80);
 const fast=advance(high,400),normal=advance({...high,legacy:false},400);assert.ok(fast.active.y>normal.active.y);assert.equal(fallInterval({...high,legacy:false}),FALL_MS);
});
test('legacy still accepts complex VS attack pieces and preserves them through hold',()=>{
 const received=receiveAttack(newGame({mode:'versus',seed:1,legacy:true}),12,42,1,20),held=act(received,'hold');assert.equal(held.active.cells.length,12);assert.equal(held.active.garbage,true);assert.ok(held.next.every(s=>s.cells.length===4));
 assert.equal(gameDifficulty(held).maxCells,4);assert.ok(fallInterval(held)<FALL_MS);
});
test('co-op shares legacy gravity and keeps every controller queue at four cells',()=>{
 const state=newCoop([0,1],5,24,true);state.team.lines=100;
 const next=coopAdvance(state,200);assert.ok(next.players.every(p=>p.game.active.y>0));
 let held=coopAct(next,0,'hold');assert.equal(held.team.legacy,true);assert.ok(held.players.every(p=>p.game.next.every(s=>s.cells.length===4)));
});
test('touch compatibility clicks cannot issue a second action; keyboard/assistive activation still works',()=>{
 const guard=createTouchClickGuard();assert.equal(guard.allow('a',0,10),true);guard.pointer('a',20);assert.equal(guard.allow('a',0,25),false);assert.equal(guard.allow('a',1,900),false);assert.equal(guard.allow('b',0,25),true);assert.equal(guard.allow('a',0,900),true);
});
