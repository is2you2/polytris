import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, advance, fits, rotate, normalize, clearRows, ghostY, difficulty, complexShape, WIDTH, HEIGHT, FALL_MS, LOCK_MS } from '../src/lib/services/game-rules.ts';
const random = () => .5;
const emptyBoard = () => Array.from({length:HEIGHT}, () => Array(WIDTH).fill(''));
const square = { cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}], color:'mint', x:4, y:0 };
function stateWith(active=square) { return { ...newGame(random), active }; }
function almostClear(state) {
 const board=emptyBoard();
 for(let y=18;y<20;y++) board[y]=Array.from({length:WIDTH},(_,x)=>x===4||x===5?'':'blue');
 return {...state,board,active:square};
}
test('new game has an empty board, three previews, valid spawn and four-cell pieces',()=>{
 const s=newGame(random);
 assert.equal(s.board.length,20);assert.ok(s.board.every(r=>r.length===10&&r.every(c=>!c)));
 assert.equal(s.next.length,3);assert.ok(fits(s.board,s.active));assert.equal(s.active.cells.length,4);
 assert.equal(s.lines,0);assert.equal(s.status,'running');
});
test('seven-bag supplies all seven distinct tetrominoes before repeating',()=>{
 let s=newGame(random);const seen=new Set();
 for(let i=0;i<7;i++) { seen.add(JSON.stringify(s.active.cells));s=forceDrop({...s,board:emptyBoard()},random); }
 assert.equal(seen.size,7);
});
test('movement stops at walls and settled cells',()=>{
 let s=stateWith();for(let i=0;i<20;i++)s=act(s,'left',random);
 assert.equal(s.active.x,0);assert.equal(act(s,'left',random),s);
 const board=emptyBoard();board[0][2]='blue';s={...s,board};
 assert.equal(act(s,'right',random),s);
});
test('four rotations restore a shape; wall kicks keep rotations inside board',()=>{
 const cells=[{x:0,y:0},{x:0,y:1},{x:0,y:2},{x:0,y:3}];
 let rotated=cells;for(let i=0;i<4;i++)rotated=rotate(rotated);
 assert.deepEqual(rotated,normalize(cells));
 const s=stateWith({...square,cells,x:9});const next=act(s,'rotate',random);
 assert.ok(fits(next.board,next.active));assert.equal(next.active.cells.length,4);assert.notDeepEqual(next.active.cells,cells);
});
test('soft drop scores; ghost matches hard-drop placement and new piece spawns',()=>{
 let s=stateWith();s=act(s,'down',random);assert.equal(s.active.y,1);assert.equal(s.score,1);
 const y=ghostY(s);assert.equal(y,18);assert.ok(!fits(s.board,{...s.active,y:y+1}));
 const next=forceDrop(s,random);assert.equal(next.pieces,1);assert.equal(next.board[18][4],'mint');assert.equal(next.board[19][5],'mint');
 assert.equal(next.score,35);assert.equal(next.active.y,0);
});
test('gravity is fixed, with a separate lock delay',()=>{
 const s=stateWith();assert.equal(advance(s,FALL_MS-1,random).active.y,0);assert.equal(advance(s,FALL_MS,random).active.y,1);
 const floor=stateWith({...square,y:18});assert.equal(advance(floor,LOCK_MS-1,random).pieces,0);assert.equal(advance(floor,LOCK_MS,random).pieces,1);
 const landing=stateWith({...square,y:17});assert.equal(advance(landing,FALL_MS,random).pieces,0);
 assert.equal(advance({...s,lines:100},FALL_MS,random).active.y,1);
});
test('grounded movements cannot reset the lock delay indefinitely',()=>{
 let s=stateWith({...square,y:18});
 for(let i=0;i<14;i++) { s=advance(s,100,random);s=act(s,i%2?'left':'right',random); }
 assert.equal(s.lockResets,12);assert.equal(advance(s,LOCK_MS,random).pieces,1);
});
test('multiple rows clear together, combo increases, empty placements break it',()=>{
 let s=forceDrop(almostClear(stateWith()),random);
 assert.equal(s.lines,2);assert.equal(s.combo,2);assert.equal(s.lastClear,2);assert.ok(s.board.every(r=>r.every(c=>!c)));
 const before=s.score;s=forceDrop(almostClear(s),random);
 assert.equal(s.lines,4);assert.equal(s.combo,4);assert.equal(s.bestCombo,4);assert.equal(s.score-before,636);
 s=forceDrop({...s,active:square},random);assert.equal(s.combo,0);assert.equal(s.bestCombo,4);
});
test('cleared rows compact remaining cells down without mutating the source',()=>{
 const b=emptyBoard();b[19]=Array(10).fill('mint');b[18][3]='blue';
 const result=clearRows(b);assert.equal(result.count,1);assert.equal(result.board[19][3],'blue');assert.equal(b[19][3],'mint');
});
test('blocked spawn and locking above ceiling end the game',()=>{
 let s=stateWith();const next=s.next[0];const x=Math.floor((10-Math.max(...next.cells.map(c=>c.x))-1)/2);
 const board=emptyBoard();for(const c of next.cells) board[c.y][x+c.x]='blue';
 // Lock a separate square at the floor, preserving the obstruction at spawn.
 s={...s,board,active:{...square,x:0,y:18}};
 assert.equal(forceDrop(s,random).status,'over');
 const blocked=emptyBoard();blocked[0][4]='blue';blocked[0][5]='blue';
 s={...stateWith({...square,y:-2}),board:blocked};assert.equal(forceDrop(s,random).status,'over');
});
test('paused and ended games ignore actions and time',()=>{
 for(const status of ['paused','over']) { const s={...stateWith(),status};assert.equal(forceDrop(s,random),s);assert.equal(advance(s,10000,random),s); }
});
test('difficulty grows complexity while retaining majority four-cell blocks',()=>{
 assert.deepEqual(difficulty(0),{level:1,maxCells:4,complexChance:0,remaining:5,experience:0,progress:0});
 assert.equal(difficulty(5).maxCells,5);assert.equal(difficulty(10).maxCells,6);assert.equal(difficulty(100).maxCells,12);
 assert.ok(difficulty(1000).complexChance<.5);
 let s={...stateWith(),lines:40};s=forceDrop(s,()=>0);assert.equal(s.next.at(-1).cells.length,12);
 s=forceDrop({...s,board:emptyBoard()},()=>.99);assert.equal(s.next.at(-1).cells.length,4);
});
test('generated polyominoes contain unique, connected cells and fit the board',()=>{
 let seed=12345;const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
 for(let size=5;size<=12;size++)for(let trial=0;trial<100;trial++){
  const shape=complexShape(size,rng);assert.equal(shape.cells.length,size);
  const keys=new Set(shape.cells.map(c=>`${c.x},${c.y}`));assert.equal(keys.size,size);
  const seen=new Set();const queue=[shape.cells[0]];
  while(queue.length){const c=queue.pop(),key=`${c.x},${c.y}`;if(seen.has(key))continue;seen.add(key);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const n={x:c.x+dx,y:c.y+dy};if(keys.has(`${n.x},${n.y}`)&&!seen.has(`${n.x},${n.y}`))queue.push(n);}}
  assert.equal(seen.size,size);assert.ok(fits(emptyBoard(),{...shape,x:0,y:0}));
 }
});

test('first hold stores the active block, advances queue once, and preserves scoring',()=>{
 const s={...stateWith(),score:123,combo:2,lines:10,fallMs:700,lockMs:300,lockResets:5};
 const next=act(s,'hold',random);
 assert.equal(s.held,null);assert.equal(s.holdUsed,false);
 assert.deepEqual(next.held,{cells:s.active.cells,color:s.active.color});
 assert.deepEqual(next.active.cells,s.next[0].cells);assert.deepEqual(next.next.slice(0,2),s.next.slice(1));
 assert.equal(next.next.length,3);assert.equal(next.holdUsed,true);
 assert.equal(next.score,123);assert.equal(next.combo,2);assert.equal(next.lines,10);assert.equal(next.pieces,0);
 assert.equal(next.fallMs,0);assert.equal(next.lockMs,0);assert.equal(next.lockResets,0);
 assert.equal(act(next,'hold',random),next);
});
test('locking unlocks hold; swapping occupied hold does not consume the queue or bag',()=>{
 let s=act(stateWith(),'hold',random);const stored=s.held;
 s=forceDrop(s,random);assert.equal(s.holdUsed,false);
 const oldActive=s.active;const next=s.next;const bag=s.bag;
 const swapped=act(s,'hold',()=>{throw Error('swap must not draw randomness');});
 assert.deepEqual(swapped.active.cells,stored.cells);assert.equal(swapped.active.y,0);
 assert.deepEqual(swapped.held.cells,oldActive.spawnCells);assert.equal(swapped.next,next);assert.equal(swapped.bag,bag);
 assert.equal(swapped.holdUsed,true);assert.equal(swapped.combo,s.combo);
});
test('hold restores original orientation of a rotated complex block',()=>{
 const shape=complexShape(5,random);
 let s={...stateWith(),active:{...shape,spawnCells:shape.cells,x:3,y:5}};
 s=act(s,'rotate',random);assert.notDeepEqual(s.active.cells,shape.cells);
 s=act(s,'hold',random);assert.deepEqual(s.held.cells,shape.cells);
 s=forceDrop(s,random);s=act(s,'hold',random);
 assert.deepEqual(s.active.cells,shape.cells);assert.equal(s.active.cells.length,5);assert.equal(s.active.y,0);
});
test('holding into a blocked spawn ends the game; paused/over hold is ignored',()=>{
 let s=stateWith({...square,x:0,y:15});const incoming=s.next[0];
 const x=Math.floor((WIDTH-Math.max(...incoming.cells.map(c=>c.x))-1)/2);
 const board=emptyBoard();for(const c of incoming.cells)board[c.y][x+c.x]='blue';
 assert.equal(act({...s,board},'hold',random).status,'over');
 for(const status of ['paused','over']){const stopped={...s,status};assert.equal(act(stopped,'hold',random),stopped);}
 assert.equal(newGame(random).held,null);assert.equal(newGame(random).holdUsed,false);
});
