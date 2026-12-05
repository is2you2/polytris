import {forcePlayerDrop} from '../src/lib/services/drop-control.ts';
import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';import assert from 'node:assert/strict';
import {newGame,act,advance,adjustExperience,receiveAttack,gameDifficulty} from '../src/lib/services/game-rules.ts';
import {createVersusMatch} from '../src/lib/services/computer-match.ts';
import {createVersusSession} from '../src/lib/services/versus-session.ts';
const blank=state=>state.board.map(row=>row.map(()=>''));
function prepare(state,rows){const board=blank(state);for(let y=board.length-rows;y<board.length;y++)board[y]=Array.from({length:10},(_,x)=>x===4?'':'mint');return {...state,board,active:{x:4,y:0,color:'cyan',cells:Array.from({length:rows},(_,y)=>({x:0,y}))}};}
function player(){return {state:newGame({mode:'versus',seed:42,rows:24}),act(action){this.state=act(this.state,action);},receive(cells,seed,from,xp){this.state=receiveAttack(this.state,cells,seed,from,xp);},adjustExperience(delta){this.state=adjustExperience(this.state,delta);},end(){this.state={...this.state,status:'over'};}};}
function miss(p){p.state={...p.state,board:blank(p.state)};forcePlayerDrop(p);}
test('a finished clear streak sends one accumulated block and one XP gift, never a rain of intermediate attacks',()=>{
 for(const [clears,expected]of [[[1],0],[[2],5],[[4],9],[[1,1],5],[[2,1,2],11],[[6,6],20]]){
  const a=player(),b=player(),match=createVersusMatch([a,b],42);let lines=0;
  for(const rows of clears){a.state=prepare(a.state,rows);forcePlayerDrop(a);lines+=rows;match.resolve();assert.equal(b.state.incoming.length,0);assert.equal(a.state.experienceShift,0);assert.equal(a.state.lastEvent.attackCells,0);}
  const heldXp=gameDifficulty(a.state).experience;a.act('hold');match.resolve();assert.equal(b.state.incoming.length,0);a.state=advance(a.state,1);match.resolve();assert.equal(b.state.incoming.length,0);
  miss(a);match.resolve();assert.equal(b.state.incoming.length,expected?1:0);
  if(expected){assert.deepEqual(a.state.attackEvent,{id:a.state.pieces,lines,combo:lines,cells:Math.min(20,lines*2)});assert.equal(b.state.incoming[0].cells.length,expected);assert.equal(b.state.incoming[0].attackExperience,heldXp/2);assert.equal(gameDifficulty(a.state).experience,heldXp/2);assert.equal(gameDifficulty(b.state).experience,heldXp/2);}
  match.resolve();match.tick(1);assert.equal(b.state.incoming.length,expected?1:0);
 }
});
test('new streaks start fresh; a defeated attacker never releases a pending streak',()=>{
 const a=player(),b=player(),match=createVersusMatch([a,b],42);
 a.state=prepare(a.state,2);forcePlayerDrop(a);miss(a);match.resolve();assert.equal(b.state.incoming[0].cells.length,5);
 a.state=prepare(a.state,3);forcePlayerDrop(a);match.resolve();assert.equal(b.state.incoming.length,1);miss(a);match.resolve();assert.equal(b.state.incoming.length,2);assert.equal(b.state.incoming[1].cells.length,7);
 const c=player(),d=player(),second=createVersusMatch([c,d],42);c.state=prepare(c.state,4);forcePlayerDrop(c);c.end();second.resolve();assert.equal(d.state.incoming.length,0);
});
test('a naturally locked non-clearing piece releases the streak through the host session as well',()=>{
 const session=createVersusSession(2,42,24);Object.assign(session.states[0],prepare(session.states[0],2));session.forceDrop(0);assert.deepEqual(session.drainAttacks(),[]);
 const state=session.states[0];state.board=blank(state);state.active={x:4,y:23,color:'cyan',cells:[{x:0,y:0}]};session.tick(450);
 const gifts=session.drainAttacks();assert.equal(gifts.length,1);assert.equal(gifts[0].cells,5);session.tick(1);assert.deepEqual(session.drainAttacks(),[]);
});
test('single and co-op rules retain their combos and XP without generating versus attack releases',()=>{
 for(const mode of ['single','coop']){let state=forceDrop(prepare(newGame({mode,seed:42,rows:24}),4));state=forceDrop({...state,board:blank(state)});assert.equal(state.attackEvent,null);assert.equal(state.combo,0);assert.equal(gameDifficulty(state).experience,20);}
});

test('attack size uses the actual recipient level before XP delivery, rounds up, and respects the cap',()=>{
 for(const [level,cells]of [[1,5],[2,5],[3,6],[4,6],[8,8],[40,20]]){
  const a=player(),b=player(),match=createVersusMatch([a,b],42);a.state={...a.state,lines:100};b.adjustExperience((level-1)*10);
  a.state=prepare(a.state,2);forcePlayerDrop(a);miss(a);match.resolve();
  assert.equal(b.state.incoming[0].cells.length,cells);assert.equal(a.state.attackEvent.cells,4);assert.equal(b.state.incoming[0].attackExperience,103);
  const session=createVersusSession(2,42,24);Object.assign(session.states[1],adjustExperience(session.states[1],(level-1)*10));Object.assign(session.states[0],prepare(session.states[0],2));session.forceDrop(0);session.forceDrop(0);assert.equal(session.drainAttacks()[0].cells,cells);
 }
 const a=player(),dead=player(),b=player();dead.end();b.adjustExperience(70);a.state=prepare(a.state,2);forcePlayerDrop(a);miss(a);const match=createVersusMatch([a,dead,b],42);match.resolve();assert.equal(b.state.incoming[0].cells.length,8);assert.equal(dead.state.incoming.length,0);
});
