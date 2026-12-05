import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, advance, ghostY, clearRows, difficulty, draw, versusPieceAt, complexShape, fits } from '../src/lib/services/game-rules.ts';
import { chooseBoardRows } from '../src/lib/services/board-profile.ts';
import { arenaLayout } from '../src/lib/services/canvas-layout.ts';
import { canvasResolution, duelResolution } from '../src/lib/services/canvas-resolution.ts';
import { planBot } from '../src/lib/services/bot-planner.ts';
import { seededRandom } from '../src/lib/services/game-random.ts';

test('expanded boards preserve their height through collision, clearing and gravity',()=>{
 for(const rows of [24,28,32]){
  const state=newGame({rows,seed:42});assert.equal(state.board.length,rows);
  const floor=ghostY(state);assert.ok(floor>16);
  const after=forceDrop(state);assert.equal(after.board.length,rows);assert.equal(after.pieces,1);
  const blank=Array.from({length:rows},()=>Array(10).fill(''));for(let y=rows-6;y<rows;y++)blank[y].fill('mint');
  const cleared=clearRows(blank);assert.equal(cleared.count,6);assert.equal(cleared.board.length,rows);assert.equal(cleared.rows[0].y,rows-6);
  assert.ok(fits(state.board,state.active));assert.ok(!fits(state.board,{...state.active,y:rows}));
 }
 const a=advance(newGame({rows:20,seed:42}),16000),b=advance(newGame({rows:32,seed:42}),16000);assert.ok(a.pieces>b.pieces);
});
test('all modes naturally unlock 12-cell pieces at level nine without incoming attacks',()=>{
 for(const mode of ['single','versus','coop']){
  assert.equal(difficulty(35,mode).maxCells,11);assert.equal(difficulty(40,mode).maxCells,12);assert.equal(difficulty(1000,mode).maxCells,12);
  assert.equal(draw(40,[],()=>0,mode).shape.cells.length,12);
  assert.equal(draw(40,[],()=>.99,mode).shape.cells.length,4);
 }
 const seen=new Set();
 for(let index=0;index<10000;index++){
  const shape=versusPieceAt(42,index,80);seen.add(shape.cells.length);assert.ok(shape.cells.length<=12);assert.ok(!shape.garbage);
  if(seen.size===9)break;
 }
 assert.deepEqual([...seen].sort((a,b)=>a-b),[4,5,6,7,8,9,10,11,12]);
 let state={...newGame({seed:1}),lines:40},seenSingle=false;
 for(let i=0;i<5;i++){state=forceDrop({...state,board:Array.from({length:20},()=>Array(10).fill(''))},()=>0);if(state.next.some(shape=>shape.cells.length===12))seenSingle=true;}
 assert.ok(seenSingle);
});
test('left-side game UI releases the vertical playfield for all supported board profiles',()=>{
 for(const [width,height] of [[1920,1080],[1280,720],[800,600],[390,844],[320,480],[600,600],[568,320]])for(const versus of [false,true]){
  const size=(versus?duelResolution:canvasResolution)(width,height),rows=chooseBoardRows(size.width,size.height,versus);
  assert.ok(rows>=24&&rows<=32);
  const panel=size.width;
  const l=arenaLayout(panel,size.height,'running',undefined,false,versus,rows);
  for(const rect of [l.board,...l.stats,l.hold,l.next,...l.targets,...(l.opponent?[l.opponent]:[])])assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=panel+1&&rect.y+rect.height<=size.height+1,JSON.stringify({width,height,versus,rows,rect,panel}));
  assert.ok(l.targets[0].x+l.targets[0].width<l.board.x);
  assert.equal(l.board.height/l.board.width,rows/10);
  assert.ok(l.board.y<=24,JSON.stringify({width,height,rows,l:l.board}));
 }
});
test('computer player evaluates and legally places a 12-cell block on a 32-row board',()=>{
 const state=newGame({mode:'versus',seed:1,rows:32}),shape=complexShape(12,seededRandom(17));state.active={...shape,x:Math.floor((10-Math.max(...shape.cells.map(c=>c.x))-1)/2),y:0};
 const plan=planBot(state,'hard');assert.ok(plan);assert.equal(plan.truncated,false);
 const after=plan.actions.reduce((s,a)=>a==='drop'?forceDrop(s,()=>.5):act(s,a,()=>.5),state);assert.equal(after.pieces,1);assert.equal(after.board.length,32);
});
