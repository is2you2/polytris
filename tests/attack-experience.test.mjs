import {forcePlayerDrop} from '../src/lib/services/drop-control.ts';
import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, receiveAttack, adjustExperience, attackExperience, gameDifficulty, versusPieceAt } from '../src/lib/services/game-rules.ts';
import { createComputerMatch } from '../src/lib/services/computer-match.ts';
import { createVersusSession } from '../src/lib/services/versus-session.ts';
const base=(lines=0)=>({...newGame({mode:'versus',seed:42,rows:28}),lines});
const xp=s=>gameDifficulty(s).experience;
const transfer=(a,b,cells=20)=>{const amount=attackExperience(a,b,cells);return [adjustExperience(a,-amount),receiveAttack(b,cells,123,0,amount),amount];};
function ready(s){const board=s.board.map(row=>row.map(()=>''));for(let y=26;y<28;y++)board[y]=Array.from({length:10},(_,x)=>x===4||x===5?'':'mint');return {...s,board,active:{x:4,y:0,color:'cyan',cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}]}};}
test('a gift moves XP, preserves score and lines, and immediately updates real difficulty',()=>{
 const a=base(5),b=base(4),[sent,received,amount]=transfer(a,b);
 assert.equal(amount,5);assert.equal(xp(a)+xp(b),xp(sent)+xp(received));
 assert.equal(gameDifficulty(a).level,2);assert.equal(gameDifficulty(sent).level,1);assert.equal(gameDifficulty(received).level,2);
 assert.equal(sent.lines,a.lines);assert.equal(received.lines,b.lines);assert.equal(sent.score,a.score);assert.equal(received.score,b.score);
 assert.equal(received.incoming[0].attackExperience,5);assert.equal(received.incoming[0].attackFrom,0);
 assert.deepEqual(sent.active,a.active);assert.deepEqual(sent.next,a.next);assert.deepEqual(received.next,b.next);
});
test('all held XP is halved without per-attack, net-shift or recipient caps',()=>{
 const [a,b,amount]=transfer(base(50),base(10),5);
 assert.equal(amount,50);assert.equal(xp(a),50);assert.equal(xp(b),70);
 assert.equal(gameDifficulty(a).level,6);assert.equal(gameDifficulty(b).level,8);
 const [sent,received,returned]=transfer(b,a,5);
 assert.equal(returned,35);assert.equal(xp(sent),35);assert.equal(xp(received),85);
 let active=base(50),passive=base();for(let i=0;i<8;i++)[active,passive]=transfer(active,passive);
 assert.equal(xp(active),100/256);assert.equal(xp(active)+xp(passive),100);assert.equal(gameDifficulty(active).level,1);
 assert.ok(active.experienceShift < -20);assert.ok(passive.experienceShift>20);
 const high=transfer(base(1000),adjustExperience(base(),10000));assert.equal(high[2],1000);assert.equal(xp(high[1]),11000);
 assert.equal(attackExperience(base(),base(),20),0);assert.equal(attackExperience({...base(20),status:'over'},base(),20),0);
});
test('received XP can be returned, without duplication on hold or deployment',()=>{
 let a=base(10),b=base();[a,b]=transfer(a,b);assert.equal(xp(b),10);
 const before=xp(a)+xp(b);[b,a]=transfer(b,a);assert.equal(xp(a)+xp(b),before);assert.equal(xp(b),5);
 let state=receiveAttack(base(),8,12,1,4);const initial=xp(state);state=forceDrop(state);assert.equal(xp(state),initial);assert.equal(state.active.attackExperience,4);
 state=act(state,'hold');assert.equal(state.held.attackExperience,4);state=forceDrop(state);state=act(state,'hold');assert.equal(xp(state),initial);assert.equal(state.active.attackExperience,4);
});
test('seed rolls agree at equal XP, while XP gifts actually change newly generated complexity',()=>{
 let high=adjustExperience(base(),20),low=base(),complex=0;
 for(let i=0;i<100;i++){
  assert.deepEqual(versusPieceAt(42,i,20),versusPieceAt(42,i,20));
  const board=()=>Array.from({length:28},()=>Array(10).fill(''));
  high=forceDrop({...high,board:board()});low=forceDrop({...low,board:board()});
  if(high.next.at(-1).cells.length>4)complex++;
  assert.equal(low.next.at(-1).cells.length,4);
 }
 assert.ok(complex>0);
 const solo={...newGame({seed:42}),lines:5};assert.deepEqual(adjustExperience(solo,10),solo);assert.equal(gameDifficulty({...solo,experienceShift:20}).experience,10);
});
test('computer match transfers half once, including to already burdened targets',()=>{
 const player=state=>({state,act(a){this.state=act(this.state,a);},adjustExperience(d){this.state=adjustExperience(this.state,d);},receive(c,s,f,e){this.state=receiveAttack(this.state,c,s,f,e);},end(){this.state={...this.state,status:'over'};}});
 const a=player(ready(base(4))),b=player(base()),match=createComputerMatch([a,b],42);forcePlayerDrop(a);match.resolve();assert.equal(b.state.incoming.length,0);forcePlayerDrop(a);const total=xp(a.state)+xp(b.state);match.resolve();assert.equal(a.state.experienceShift,-7);assert.equal(b.state.experienceShift,7);assert.equal(xp(a.state)+xp(b.state),total);match.resolve();assert.equal(b.state.incoming.length,1);assert.equal(b.state.experienceShift,7);
 const c=player(ready(base(4))),d=player(adjustExperience(base(),20)),full=createComputerMatch([c,d],42);forcePlayerDrop(c);full.resolve();assert.equal(d.state.incoming.length,0);forcePlayerDrop(c);full.resolve();assert.equal(c.state.experienceShift,-7);assert.equal(d.state.experienceShift,27);assert.equal(d.state.incoming.length,1);
});
test('host session moves XP with its gift and does not redeliver the event',()=>{
 const session=createVersusSession(3,42,28);const source=session.states[0];const prepared=ready(source);source.board.splice(0,source.board.length,...prepared.board);Object.assign(source.active,prepared.active);
 session.forceDrop(0);assert.deepEqual(session.drainAttacks(),[]);session.forceDrop(0);const gift=session.drainAttacks();assert.equal(gift.length,1);assert.equal(gift[0].experience,3);assert.equal(session.states[0].experienceShift,-3);assert.equal(session.states[1].experienceShift,3);assert.equal(session.states[2].experienceShift,0);
 session.tick(1);assert.deepEqual(session.drainAttacks(),[]);
});

test('fractional XP is preserved exactly and a receiver can pass that gift on',()=>{
 const first=transfer(base(3),base());assert.equal(first[2],3);
 const second=transfer(first[1],first[0]);assert.equal(second[2],1.5);assert.equal(xp(second[0]),1.5);assert.equal(xp(second[1]),4.5);
 assert.equal(xp(second[0])+xp(second[1]),6);
});
const player=state=>({state,act(a){this.state=act(this.state,a);},adjustExperience(d){this.state=adjustExperience(this.state,d);},receive(c,s,f,e){this.state=receiveAttack(this.state,c,s,f,e);},end(){this.state={...this.state,status:'over'};}});
test('simultaneous attacks use pre-transfer XP, with no player-number advantage',()=>{
 const a=player(ready(base(48))),b=player(ready(base(48))),match=createComputerMatch([a,b],42);
 forcePlayerDrop(a);forcePlayerDrop(b);match.resolve();assert.equal(a.state.incoming.length,0);assert.equal(b.state.incoming.length,0);forcePlayerDrop(a);forcePlayerDrop(b);assert.equal(xp(a.state),102);assert.equal(xp(b.state),102);match.resolve();
 assert.equal(xp(a.state),102);assert.equal(xp(b.state),102);assert.equal(a.state.incoming[0].attackExperience,51);assert.equal(b.state.incoming[0].attackExperience,51);
 match.resolve();assert.equal(a.state.incoming.length,1);assert.equal(b.state.incoming.length,1);
});
test('simultaneous forced drops also transfer from one shared snapshot',()=>{
 const queued=()=>ready(receiveAttack(receiveAttack(base(48),5,11),5,12));
 const a=player(queued()),b=player(queued()),match=createComputerMatch([a,b],42);match.tick(3000);
 assert.equal(a.state.pieces,1);assert.equal(b.state.pieces,1);assert.equal(a.state.incoming.length,1);assert.equal(b.state.incoming.length,1);
 for(const p of [a,b]){p.state={...p.state,board:p.state.board.map(row=>row.map(()=>''))};p.receive(5,99,1,0);}
 match.tick(3000);assert.equal(a.state.pieces,2);assert.equal(b.state.pieces,2);assert.equal(a.state.incoming.at(-1).attackExperience,51);assert.equal(b.state.incoming.at(-1).attackExperience,51);assert.equal(xp(a.state),102);assert.equal(xp(b.state),102);
});
test('four-player simultaneous forced attacks form a symmetric, conserving ring',()=>{
 const session=createVersusSession(4,42,28);
 for(const state of session.states){let s={...state,lines:48};for(let i=0;i<4;i++)s=receiveAttack(s,5,10+i);Object.assign(state,ready(s));}
 session.tick(3000);assert.deepEqual(session.drainAttacks(),[]);for(const state of session.states)state.board=state.board.map(row=>row.map(()=>''));
 session.tick(3000);const gifts=session.drainAttacks();assert.equal(gifts.length,4);
 for(const gift of gifts)assert.equal(gift.experience,51);
 for(const state of session.states){assert.equal(state.pieces,2);assert.equal(xp(state),102);}
});
test('repeated offensive play shifts burden instead of deleting XP, and total growth is only cleared rows',()=>{
 let active=base(50),passive=base();
 for(let i=0;i<20;i++){active={...active,lines:active.lines+1};[active,passive]=transfer(active,passive,5);assert.ok(xp(active)>=0);assert.equal(xp(active)+xp(passive),100+2*(i+1));}
 assert.ok(xp(active)<3);assert.ok(xp(passive)>137);
 assert.equal(gameDifficulty(passive).maxCells,12);assert.equal(gameDifficulty(passive).complexChance,.45);
});
