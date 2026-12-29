import test from 'node:test';import assert from 'node:assert/strict';
import {newCoop,coopAct,coopAdvance,coopGhostY,coopGhosts,coopProjection,coopFits} from '../src/lib/services/coop-rules.ts';
import {createVersusMatch} from '../src/lib/services/computer-match.ts';
import {newGame,receiveAttack,adjustExperience} from '../src/lib/services/game-rules.ts';
import {projectCoopCamera} from '../src/lib/services/coop-camera.ts';
import {createStateEncoder,createStateDecoder} from '../src/lib/services/state-protocol.ts';
import {createEmberRoomEngine} from '../src/lib/services/ember-room-engine.ts';
function player(seed){let state=newGame({mode:'versus',seed});return {get state(){return state;},set(v){state=v;},act(){},adjustExperience(delta){state=adjustExperience(state,delta);},receive(cells,seed,from,xp){state=receiveAttack(state,cells,seed,from,xp);},end(){state={...state,status:'over'};}};}
test('team attacks skip allies and eliminated allies share their surviving team victory',()=>{
 const players=Array.from({length:4},()=>player(42)),teams={0:'A',1:'A',2:'B',3:'B'},match=createVersusMatch(players,42,[0,1,2,3],teams);
 players[0].set({...players[0].state,attackEvent:{id:1,lines:2,combo:2,cells:4}});match.resolve();assert.equal(players[1].state.incoming.length,0);assert.equal(players[2].state.incoming.length,1);
 players[0].end();match.resolve();assert.equal(match.results,null);players[2].end();players[3].end();match.resolve();assert.deepEqual(match.results,['WIN','WIN','LOSE','LOSE']);
});
test('16 and 64-player cooperative worlds keep exclusive live cells and batch ghosts match individual collision rules',()=>{
 for(const count of [16,64]){let state=newCoop(Array.from({length:count},(_,i)=>i),42,32);assert.equal(state.team.board[0].length,count*6);
  const ghosts=coopGhosts(state);for(const p of state.players){assert.ok(coopFits(state,p.id,p.game.active));assert.equal(ghosts.get(p.id),coopGhostY(state,p.id));}
  for(const id of [0,count-1,Math.floor(count/2)])state=coopAct(state,id,'drop');state=coopAdvance(state,100);assert.equal(state.team.pieces,3);
  const cells=new Set();for(const p of state.players)if(!p.waiting)for(const c of p.game.active.cells){const key=`${p.game.active.x+c.x},${p.game.active.y+c.y}`;assert.ok(!cells.has(key));cells.add(key);}
 }
});
test('portrait camera follows distant players and never changes authoritative world coordinates',()=>{
 const state=newCoop(Array.from({length:64},(_,i)=>i),42,32),ghosts=coopGhosts(state),view={state:coopProjection(state,63),coopPlayers:state.players.map(p=>({playerId:p.id,state:coopProjection(state,p.id),waiting:p.waiting,ghostY:ghosts.get(p.id)})),bestScore:0,ghost:true,mode:'coop',playerId:63,playerCount:64,menuIndex:0};
 const before=structuredClone(view),right=projectCoopCamera(view,390,844),left=projectCoopCamera({...view,cameraPlayerId:0},390,844);
 assert.deepEqual(view,before);assert.ok(right.camera.offset>300);assert.equal(left.camera.offset,0);assert.ok(right.state.board[0].length<=16);assert.equal(right.state.active.x+right.camera.offset,view.state.active.x);assert.ok(right.state.active.x>=0);
 const encoder=createStateEncoder(),decoder=createStateDecoder(),raw=JSON.stringify(encoder.encode(view,0));assert.ok(raw.length<262144);const received=decoder.accept(JSON.parse(raw));assert.equal(received.playerId,63);assert.equal(received.coopPlayers.length,64);assert.equal(received.state.board[0].length,384);
});
test('room capacity grows independently of the four local device controllers and teams are captured at start',()=>{
 const host=[],out=[],engine=createEmberRoomEngine('abcdef123456','versus',4,v=>host.push(v),(peer,v)=>out.push({peer,v}),()=>({iceServers:[]}),[]);
 engine.receive(undefined,{type:'configure-room',playerCount:64,teamMode:true,requestId:'capacity'});assert.equal(engine.room.slots.length,64);
 for(let id=1;id<=3;id++)engine.receive(undefined,{type:'claim-local',playerId:id,requestId:String(id)});engine.receive(undefined,{type:'claim-local',playerId:4,requestId:'fifth'});assert.equal(engine.room.slots[4].connected,false);
 for(let id=4;id<64;id++)engine.receive('remote'+id,{type:'join'});assert.equal(engine.room.slots.filter(s=>s.connected).length,64);
 engine.receive(undefined,{type:'start'});assert.equal(engine.room.match.playerIds.length,64);assert.equal(engine.room.match.teams[0],'A');assert.equal(engine.room.match.teams[63],'B');
 engine.left('remote63');engine.receive('replacement',{type:'join'});assert.equal(engine.room.slots[63].generation,2);
});
