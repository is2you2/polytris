import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAttackPressure } from '../src/lib/services/attack-pressure.ts';
import { createComputerMatch,createVersusMatch } from '../src/lib/services/computer-match.ts';
import { newGame, receiveAttack, adjustExperience, act } from '../src/lib/services/game-rules.ts';
const queued=(count)=>{let s=newGame({mode:'versus',seed:42,rows:28});for(let i=0;i<count;i++)s=receiveAttack(s,5,7+i,1);return s;};
test('pressure starts at two queued pieces, then forces a drop after three seconds',()=>{
 const pressure=createAttackPressure(2),single=queued(1),two=queued(2);
 assert.equal(pressure.tick(single,10000),false);assert.equal(pressure.state.remainingMs,null);
 assert.equal(pressure.tick(two,1000),false);assert.equal(pressure.state.remainingMs,2000);
 assert.equal(pressure.tick(act(two,'rotate'),1900),false);assert.equal(pressure.state.remainingMs,100);
 assert.equal(pressure.tick(two,100),true);
 const standard=createAttackPressure();standard.tick(queued(1),10000);assert.equal(standard.state.remainingMs,null);standard.tick(queued(2),1000);assert.equal(standard.state.remainingMs,2000);
});
test('pause freezes pressure, dequeueing below the threshold cancels it and arrivals never reset it',()=>{
 const pressure=createAttackPressure(2);let s=queued(2);pressure.tick(s,1000);
 pressure.tick({...s,status:'paused'},5000);assert.equal(pressure.state.remainingMs,2000);
 s=receiveAttack(s,5,33,1);pressure.tick(s,500);assert.equal(pressure.state.remainingMs,1500);
 s=forceDrop(s);pressure.sync(s);assert.equal(pressure.state.remainingMs,3000);
 s=act(s,'hold');pressure.sync(s);assert.equal(s.incoming.length,1);assert.equal(pressure.state.remainingMs,null);
});
test('host match forces one real placement and activates the attack via the existing action path',()=>{
 const make=(state)=>({state,act(action){this.state=act(this.state,action,()=>.5);},adjustExperience(delta){this.state=adjustExperience(this.state,delta);},receive(cells,seed,from,experience){this.state=receiveAttack(this.state,cells,seed,from,experience);},end(){this.state={...this.state,status:'over'};}});
 const you=make(queued(2)),cpu=make(newGame({mode:'versus',seed:42,rows:28})),match=createComputerMatch([you,cpu],42);
 match.tick(2900);assert.equal(you.state.pieces,0);assert.equal(match.pressures[0].remainingMs,100);
 match.tick(100);assert.equal(you.state.pieces,1);assert.ok(you.state.active.garbage);assert.equal(you.state.incoming.length,1);assert.equal(match.pressures[0].remainingMs,null);
});

test('a voluntary placement gives the newly spawned piece its own full countdown',()=>{
 const pressure=createAttackPressure(2);let s=queued(3);pressure.tick(s,2900);assert.equal(pressure.state.remainingMs,100);
 s=forceDrop(s);pressure.sync(s);assert.equal(s.incoming.length,2);assert.equal(pressure.state.remainingMs,3000);
 assert.equal(pressure.tick(s,100),false);assert.equal(pressure.state.remainingMs,2900);
});

test('three and four player matches allow one queued attack, then force from two and skip eliminated targets',async()=>{
 const {createVersusSession}=await import('../src/lib/services/versus-session.ts');
 const make=state=>({state,act(action){this.state=act(this.state,action,()=>.5);},adjustExperience(delta){this.state=adjustExperience(this.state,delta);},receive(cells,seed,from,experience){this.state=receiveAttack(this.state,cells,seed,from,experience);},end(){this.state={...this.state,status:'over'};}});
 for(const count of [3,4]){
  const players=Array.from({length:count},(_,i)=>make(i===0?queued(1):newGame({mode:'versus',seed:42,rows:28}))),match=createVersusMatch(players,42);
  match.tick(10000);assert.equal(players[0].state.pieces,0);assert.equal(match.pressures[0].limit,2);
  players[0].receive(5,123,1,0);match.tick(2999);assert.equal(players[0].state.pieces,0);match.tick(1);assert.equal(players[0].state.pieces,1);assert.equal(players[0].state.incoming.length,1);
  const session=createVersusSession(count,42,28);Object.assign(session.states[0],queued(2));session.tick(3000);assert.equal(session.states[0].pieces,1);
 }
 const players=Array.from({length:4},()=>make(newGame({mode:'versus',seed:42})));players[1].state.status='over';
 players[0].state={...players[0].state,lines:2,attackEvent:{id:1,lines:2,combo:2,cells:7}};
 const match=createVersusMatch(players,42);match.resolve();assert.equal(players[2].state.incoming.length,1);assert.equal(players[3].state.incoming.length,0);assert.equal(players[2].state.incoming[0].attackFrom,0);
});
