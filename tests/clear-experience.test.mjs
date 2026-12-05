import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,act,clearExperience,gameDifficulty,adjustExperience,attackExperience,receiveAttack} from '../src/lib/services/game-rules.ts';
import {newCoop,coopAct,coopProjection} from '../src/lib/services/coop-rules.ts';
function prepared(state,count){
 const board=Array.from({length:24},()=>Array(10).fill(''));
 for(let y=24-count;y<24;y++)board[y]=Array.from({length:10},(_,x)=>x===4?'':'mint');
 return {...state,board,active:{x:4,y:0,color:'cyan',cells:Array.from({length:count},(_,y)=>({x:0,y}))}};
}
test('simultaneous rows and prior combo rows award additive bonuses, including six-line clears',()=>{
 assert.equal(clearExperience(0,100),0);
 for(const [rows,xp]of [[1,2],[2,6],[3,12],[4,20],[6,42]])assert.equal(clearExperience(rows,rows),xp);
 assert.equal(clearExperience(1,2),2.5);assert.equal(clearExperience(1,3),3);assert.equal(clearExperience(2,4),8);
});
test('single clear bonuses persist, feed level-up events and the next generated piece, and reset only the streak on a miss',()=>{
 let state=forceDrop(prepared(newGame({mode:'single',seed:42}),4),()=>0);
 assert.equal(gameDifficulty(state).experience,20);assert.equal(state.experienceBonus,12);assert.equal(state.lastEvent.experienceGain,20);assert.equal(state.lastEvent.levelAfter,3);assert.equal(state.next.at(-1).cells.length,6);
 state=forceDrop(prepared(state,1),()=>0);assert.equal(state.lastEvent.experienceGain,4);assert.equal(gameDifficulty(state).experience,24);
 state=forceDrop({...state,board:Array.from({length:24},()=>Array(10).fill(''))},()=>0);assert.equal(state.combo,0);assert.equal(gameDifficulty(state).experience,24);
 state=forceDrop(prepared(state,1),()=>0);assert.equal(state.lastEvent.experienceGain,2);assert.equal(gameDifficulty(state).experience,26);
});
test('versus gifts halve all XP including bonuses and clamp correctly without losing earned bonus XP',()=>{
 const sender=forceDrop(prepared(newGame({mode:'versus',seed:42}),4)),receiver=newGame({mode:'versus',seed:43});
 const gift=attackExperience(sender,receiver,8);assert.equal(gift,10);
 const sent=adjustExperience(sender,-gift),received=receiveAttack(receiver,8,42,0,gift);
 assert.equal(gameDifficulty(sent).experience,10);assert.equal(gameDifficulty(received).experience,10);assert.equal(sent.experienceBonus,12);
 assert.equal(gameDifficulty(adjustExperience(sender,-1e9)).experience,0);
 assert.equal(gameDifficulty(forceDrop({...sent,board:Array.from({length:24},()=>Array(10).fill(''))})).experience,10);
});
test('co-op shares six-line bonus XP and synchronizes each controller queue difficulty',()=>{
 let state=newCoop([0,1],42,24),board=Array.from({length:24},()=>Array(12).fill(''));
 for(let y=18;y<24;y++)board[y]=Array.from({length:12},(_,x)=>x===1?'':'mint');
 state.team.board=board;for(const player of state.players)player.game.board=board;
 state.players[0].game.active={x:1,y:0,color:'cyan',cells:Array.from({length:6},(_,y)=>({x:0,y}))};state.players[0].waiting=false;
 state=placeCoop(state,0);assert.equal(state.team.lines,6);assert.equal(state.team.lastEvent.experienceGain,42);assert.equal(gameDifficulty(state.team).experience,42);
 for(const player of state.players){assert.equal(player.game.experienceBonus,30);assert.equal(gameDifficulty(coopProjection(state,player.id)).experience,42);}
});

// Existing row/XP tests explicitly confirm placement; drop-grace tests cover the pause.
function placeCoop(state,id){return coopAct(coopAct(state,id,'drop'),id,'drop');}
