import test from 'node:test';
import assert from 'node:assert/strict';
import {newCoop,coopAct,coopAdvance,coopFits,coopGhostY,coopProjection} from '../src/lib/services/coop-rules.ts';
import {renderArena} from '../src/lib/services/canvas-renderer.ts';
const square=(x,y,color='cyan')=>({x,y,color,cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}],spawnCells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}]});
function clean(state){state.team.board=state.team.board.map(row=>row.map(()=>''));state.players.forEach(p=>p.game.board=state.team.board);return state;}
function invariant(state){const occupied=new Set();for(const p of state.players)if(!p.waiting){assert.ok(coopFits(state,p.id,p.game.active));for(const c of p.game.active.cells){const key=`${p.game.active.x+c.x},${p.game.active.y+c.y}`;assert.ok(!occupied.has(key));occupied.add(key);}}}
test('co-op creates one widened board, distinct deterministic queues and shared score/level',()=>{
 for(const ids of [[0,1],[0,2,3],[0,1,2,3]]){const a=newCoop(ids,42,28),b=newCoop(ids,42,28);assert.deepEqual(a,b);assert.equal(a.team.board[0].length,ids.length*6);invariant(a);
  const next=placeCoop(a,ids[0]);assert.equal(next.team.pieces,1);assert.ok(next.team.score>0);for(const id of ids)assert.equal(coopProjection(next,id).score,next.team.score);assert.equal(a.team.pieces,0);}
});
test('live pieces block lateral motion and rotation, and hard drop cannot cement a floating piece',()=>{
 let state=clean(newCoop([0,1],13));state.players[0].game.active=square(4,3);state.players[1].game.active=square(4,10,'pink');
 assert.equal(coopGhostY(state,0),8);state=placeCoop(state,0);assert.equal(state.players[0].game.active.y,8);assert.equal(state.team.pieces,0);assert.ok(state.team.board.every(row=>row.every(c=>!c)));
 state=coopAdvance(state,900);assert.equal(state.team.pieces,0);assert.equal(state.players[0].game.active.y,9);invariant(state);
 // Move the lower piece aside: the upper one resumes falling, with no stale lock timer.
 state=coopAct(state,1,'right');state=coopAct(state,1,'right');const prior=state.players[0].game.active.y;state=coopAdvance(state,810);assert.ok(state.players[0].game.active.y>prior);invariant(state);
 state.players[0].game.active=square(3,3);state.players[1].game.active=square(5,3,'pink');assert.equal(coopAct(state,0,'right'),state);assert.equal(coopAct(state,1,'left'),state);
});
test('clearing shared rows preserves width, updates both projections and never intersects another live piece',()=>{
 let state=clean(newCoop([0,1],7));const rows=state.team.board.length,width=state.team.board[0].length;
 state.team.board[rows-1]=Array(width).fill('mint');state.team.board[rows-1][0]='';state.team.board[rows-1][1]='';
 state.players[0].game.active=square(0,rows-2);state.players[1].game.active=square(5,rows-3,'pink');
 state=placeCoop(state,0);assert.equal(state.team.lines,1);assert.equal(state.team.combo,1);assert.equal(state.team.lastEvent.attackCells,0);assert.ok(state.team.board.every(row=>row.length===width));assert.equal(coopProjection(state,1).lines,1);invariant(state);
});
test('hold is individual, limited to one use per piece, and blocked live spawn waits instead of ending the team',()=>{
 let state=clean(newCoop([0,1],8));const second=structuredClone(state.players[1].game.active);state=coopAct(state,0,'hold');assert.ok(state.players[0].game.held);assert.equal(state.players[1].game.held,null);assert.deepEqual(state.players[1].game.active,second);assert.equal(coopAct(state,0,'hold'),state);
 // Leave only P1\'s spawn region open in the settled board, then occupy it with P2.
 state=clean(newCoop([0,1],8));state.team.board[0]=state.team.board[0].map((_,x)=>x<2?'':'mint');state.team.board[1]=[...state.team.board[0]];
 state.players[0].game.active=square(4,20);state.players[0].game.held=square(0,0);state.players[0].game.holdUsed=false;state.players[1].game.active=square(0,0,'pink');
 state=coopAct(state,0,'hold');assert.equal(state.team.status,'running');assert.equal(state.players[0].waiting,true);state=coopAct(state,1,'down');state=coopAct(state,1,'down');assert.equal(state.players[0].waiting,false);invariant(state);
});
test('co-op pauses all gravity; randomized four-controller play keeps every live tile exclusive',()=>{
 let state=newCoop([0,1,2,3],812);const paused={...state,team:{...state.team,status:'paused'}};assert.equal(coopAdvance(paused,1000),paused);assert.equal(placeCoop(paused,1),paused);
 let seed=5;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;},actions=['left','right','rotate','rotateBack','down','hold','drop'];
 for(let i=0;i<1500&&state.team.status==='running';i++){const before=structuredClone(state);const after=coopAct(state,Math.floor(random()*4),actions[Math.floor(random()*actions.length)]);assert.deepEqual(state,before);state=coopAdvance(after,16);if(state.team.status==='running')invariant(state);}
});
test('shared canvas renders every controller label and a wide grid without opponent screens',()=>{
 const labels=[],rects=[],target={};const ctx=new Proxy(target,{get(t,key){if(key==='fillText')return text=>labels.push(text);if(key==='fillRect')return (...r)=>rects.push(r);if(key==='createLinearGradient')return ()=>({addColorStop(){}});return t[key]??(()=>{});},set(t,k,v){t[k]=v;return true;}});
 const coop=newCoop([0,1,2,3],19,28);const layout=renderArena(ctx,960,540,{state:coopProjection(coop,0),coopPlayers:coop.players.map(p=>({playerId:p.id,state:coopProjection(coop,p.id),waiting:p.waiting,ghostY:coopGhostY(coop,p.id)})),mode:'coop',localVersus:true,humanPlayers:true,bestScore:0,ghost:true,playerId:0,playerCount:4,menuIndex:0});
 for(const p of ['P1','P2','P3','P4'])assert.ok(labels.includes(p));assert.equal(layout.opponents.length,0);assert.equal(layout.board.width/24,layout.board.height/28);assert.ok(rects.length>24*28);
});

// Existing row/XP tests explicitly confirm placement; drop-grace tests cover the pause.
function placeCoop(state,id){return coopAct(coopAct(state,id,'drop'),id,'drop');}
