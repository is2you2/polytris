import {forcePlayerDrop} from '../src/lib/services/drop-control.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createComputerMatch, createVersusMatch } from '../src/lib/services/computer-match.ts';
import { newGame, act, receiveAttack, adjustExperience, advance } from '../src/lib/services/game-rules.ts';
import { planBot } from '../src/lib/services/bot-planner.ts';
import { arenaLayout } from '../src/lib/services/canvas-layout.ts';
function player(seed){let state=newGame({mode:'versus',seed});return {get state(){return state;},act(a){state=act(state,a);},tick(ms){state=advance(state,ms);},set(s){state=s;},adjustExperience(delta){state=adjustExperience(state,delta);},receive(cells,seed,from,experience){state=receiveAttack(state,cells,seed,from,experience);},end(){state={...state,status:'over'};}};}

test('offline match uses matching seed sequences and applies each combo attack once',()=>{
 const a=player(42),b=player(42),match=createComputerMatch([a,b],42);
 assert.deepEqual(a.state.next,b.state.next);
 const board=a.state.board.map(row=>[...row]);for(let y=18;y<20;y++)board[y]=Array.from({length:10},(_,x)=>x===4||x===5?'':'blue');
 a.set({...a.state,board,active:{x:4,y:0,color:'mint',cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}]}});
 forcePlayerDrop(a);match.resolve();assert.equal(b.state.incoming.length,0);forcePlayerDrop(a);match.resolve();assert.equal(b.state.incoming.length,1);assert.equal(b.state.incoming[0].cells.length,5);assert.equal(b.state.incoming[0].attackFrom,0);
 const queue=structuredClone(b.state.next);match.resolve();assert.equal(b.state.incoming.length,1);assert.deepEqual(b.state.next,queue);
 const second=b.state.board.map(row=>[...row]);for(let y=18;y<20;y++)second[y]=Array.from({length:10},(_,x)=>x===4||x===5?'':'blue');
 b.set({...b.state,board:second,active:{x:4,y:0,color:'mint',cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}]}});forcePlayerDrop(b);match.resolve();assert.equal(a.state.incoming.length,0);forcePlayerDrop(b);match.resolve();assert.equal(a.state.incoming.length,1);assert.equal(a.state.incoming[0].attackFrom,1);
});
test('match settles wins, losses and draws and freezes both players',()=>{
 for(const [over,result] of [[[false,true],'WIN'],[[true,false],'LOSE'],[[true,true],'DRAW']]){
  const a=player(1),b=player(1);if(over[0])a.end();if(over[1])b.end();
  const match=createComputerMatch([a,b],1);assert.equal(match.resolve(),result);assert.equal(match.resolve(),result);assert.equal(a.state.status,'over');assert.equal(b.state.status,'over');
 }
});
test('bot input executes legally with gravity advancing between inputs',()=>{
 const cpu=player(7);let placements=0;
 for(let turn=0;turn<12&&cpu.state.status==='running';turn++){
  const plan=planBot(cpu.state,'normal');assert.ok(plan);
  for(const action of plan.actions){if(action==='drop')forcePlayerDrop(cpu);else cpu.act(action);cpu.tick(30);if(cpu.state.status==='over')break;}
  placements=cpu.state.pieces;
 }
 assert.ok(placements>=8);
});
test('side-by-side duel panels keep game UI inside small and large panel bounds',()=>{
 for(const [w,h] of [[480,540],[360,540],[284,320],[422,390],[200,300],[250,374],[320,360],[341,384]]){
  const l=arenaLayout(w,h,'running',undefined,true);
  for(const r of [l.board,...l.stats,l.hold,l.next,...l.targets])assert.ok(r.x>=0&&r.y>=0&&r.width>0&&r.height>0&&r.x+r.width<=w+1&&r.y+r.height<=h+1,JSON.stringify({w,h,r}));
 }
});

test('duel renderer supports both complete boards and the portrait opponent preview',async()=>{
 const { renderArena }=await import('../src/lib/services/canvas-renderer.ts');
 const ctx=new Proxy({}, {get(target,key){if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});if(key==='measureText')return text=>({width:text.length*6});return target[key]??(()=>{});},set(target,key,value){target[key]=value;return true;}});
 const state=newGame({mode:'versus',seed:1});
 const other={state,bestScore:0,ghost:false,mode:'versus',localVersus:true,playerId:1,playerCount:2,menuIndex:0};
 for(const [w,h] of [[960,540],[720,540],[568,320],[390,844],[320,568]])for(const status of ['running','paused','over']){
  const layout=renderArena(ctx,w,h,{...other,state:{...state,status},playerId:0,opponent:other,result:status==='over'?'WIN':null});
  for(const target of layout.targets)assert.ok(target.x>=0&&target.y>=0&&target.x+target.width<=w&&target.y+target.height<=h);
 }
});


test('mixed seats keep their player IDs, ignore unused seats and use the shared two-piece threshold',()=>{
 const players=Array.from({length:4},()=>player(19));const match=createVersusMatch(players,19,[0,2]);
 players[0].set({...players[0].state,lines:10,attackEvent:{id:1,lines:2,combo:2,cells:7}});match.resolve();
 assert.equal(players[2].state.incoming.length,1);assert.equal(players[2].state.incoming[0].attackFrom,0);assert.equal(players[1].state.incoming.length,0);assert.equal(players[3].state.incoming.length,0);
 players[2].receive(5,1,0,0);assert.notEqual(match.pressures[2].remainingMs,null);
 players[2].end();assert.equal(match.resolve(),'WIN');assert.equal(match.results[0],'WIN');assert.equal(match.results[2],'LOSE');
});
