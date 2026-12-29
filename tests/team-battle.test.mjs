import test from 'node:test';import assert from 'node:assert/strict';
import {newCoop,coopAct,coopAdvance,coopProjection,coopGhosts} from '../src/lib/services/coop-rules.ts';
import {receiveAttack,adjustExperience,gameDifficulty} from '../src/lib/services/game-rules.ts';
import {createTeamBattle} from '../src/lib/services/team-battle.ts';
function game(members,seed){let state=newCoop(members,seed,24,false,'versus');return {
 get raw(){return state;},set raw(v){state=v;},get playerIds(){return members;},get teamState(){return state.team;},get state(){return coopProjection(state,members[0]);},playerState:id=>coopProjection(state,id),
 get players(){const ghosts=coopGhosts(state);return state.players.map(p=>({playerId:p.id,state:coopProjection(state,p.id),waiting:p.waiting,ghostY:ghosts.get(p.id)}));},
 act(id,a){state=coopAct(state,id,a);},tick(ms){state=coopAdvance(state,ms);},receive(...args){state={...state,team:receiveAttack(state.team,...args)};},adjustExperience(delta){state={...state,team:adjustExperience(state.team,delta)};},end(){state={...state,team:{...state.team,status:'over'}};},forceDrop(){this.act(members[0],'drop');},pause(){},togglePause(){}
 };}
const square=(x,y)=>({x,y,color:'mint',cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}]});
test('2v2 is two cooperative worlds with independent simultaneous blocks, shared team score and fair queues',()=>{
 const battle=createTeamBattle([0,1,2,3],{0:'A',1:'B',2:'A',3:'B'},42,game),a=battle.group(0).game,b=battle.group(1).game;
 assert.equal(battle.groups.length,2);assert.equal(a,battle.group(2).game);assert.notEqual(a,b);assert.equal(a.teamState.board[0].length,12);
 assert.deepEqual(a.playerState(0).active.cells,b.playerState(1).active.cells);assert.deepEqual(a.playerState(2).next.map(p=>p.cells),b.playerState(3).next.map(p=>p.cells));
 const oldB=structuredClone(b.raw);a.act(0,'drop');assert.equal(a.playerState(0).pieces,1);assert.equal(a.playerState(2).pieces,0);assert.ok(a.playerState(2).score>0);assert.deepEqual(a.playerState(2).board,a.playerState(0).board);assert.deepEqual(b.raw,oldB);
 // A teammate cannot move through another live block.
 a.raw={...a.raw,players:a.raw.players.map((p,i)=>({...p,game:{...p.game,active:square(i?5:3,4)}}))};const before=a.raw;a.act(0,'right');assert.equal(a.raw,before);
});
test('a team combo attacks once; a shared gift/XP enters the next available teammate and keeps HOLD metadata',()=>{
 const battle=createTeamBattle([0,1,2,3],{0:'A',1:'B',2:'A',3:'B'},42,game),a=battle.group(0).game,b=battle.group(1).game;
 a.raw={...a.raw,team:{...a.raw.team,lines:40,combo:2,chain:1},players:a.raw.players.map((p,i)=>({...p,game:{...p.game,active:square(i?8:0,4)}}))};
 a.act(0,'drop');assert.ok(a.teamState.attackEvent?.cells);const xp=gameDifficulty(a.teamState).experience;battle.resolve();assert.equal(b.teamState.incoming.length,1);assert.equal(gameDifficulty(a.teamState).experience,xp/2);assert.equal(gameDifficulty(b.teamState).experience,xp/2);battle.resolve();assert.equal(b.teamState.incoming.length,1);
 b.act(3,'drop');assert.equal(b.playerState(3).active.garbage,true);assert.equal(b.playerState(1).active.garbage,undefined);assert.equal(b.teamState.incoming.length,0);b.act(3,'hold');assert.equal(b.playerState(3).held.garbage,true);
});
test('A/B/C/D each own one world and a defeated world eliminates all its team members together',()=>{
 const battle=createTeamBattle([0,1,2,3,4,5,6,7],{0:'A',1:'B',2:'C',3:'D',4:'A',5:'B',6:'C',7:'D'},42,game);assert.equal(battle.groups.length,4);
 battle.group(0).game.end();battle.resolve();assert.equal(battle.results,null);assert.equal(battle.group(4).game.teamState.status,'over');battle.group(1).game.end();battle.group(2).game.end();battle.resolve();assert.equal(battle.results[3],'WIN');assert.equal(battle.results[7],'WIN');for(const id of [0,1,2,4,5,6])assert.equal(battle.results[id],'LOSE');
});
