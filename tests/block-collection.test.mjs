import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { shapeKey,collectBlock,validBlock } from '../src/lib/services/block-collection.ts';
import { newGame,act,rotate,complexShape,receiveAttack } from '../src/lib/services/game-rules.ts';
import { encodeDetails,decodeDetails } from '../src/lib/services/leaderboard-details.ts';
import { saveRun,loadRuns,submitSteamRun } from '../src/lib/services/leaderboard.ts';
import { createCanvasInput } from '../src/lib/services/canvas-input.ts';
import { arenaLayout,hitTest } from '../src/lib/services/canvas-layout.ts';
const l={cells:[{x:0,y:0},{x:0,y:1},{x:0,y:2},{x:1,y:2}],color:'orange'};
const mirror={...l,cells:l.cells.map(c=>({x:1-c.x,y:c.y}))};
const random=()=>.5;
const blank=()=>Array.from({length:20},()=>Array(10).fill(''));

test('rotations and translations deduplicate; chiral mirrors and distinct shapes remain',()=>{
 let collection={maxCells:4,shapes:[]};collection=collectBlock(collection,l);
 let cells=l.cells;for(let i=0;i<4;i++){cells=rotate(cells);collection=collectBlock(collection,{...l,cells:cells.map(c=>({x:c.x+5,y:c.y+8})),color:'blue'});}
 assert.equal(collection.shapes.length,1);assert.equal(shapeKey(l.cells),shapeKey(cells));
 collection=collectBlock(collection,mirror);assert.equal(collection.shapes.length,2);assert.notEqual(shapeKey(l.cells),shapeKey(mirror.cells));
 const square={cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}],color:'mint'};collection=collectBlock(collection,square);assert.equal(collection.shapes.length,3);
});
test('a larger block replaces the previous candidate list; smaller blocks are ignored',()=>{
 const original=collectBlock({maxCells:4,shapes:[]},l);
 const five=complexShape(5,random),six=complexShape(6,random);
 let collection=collectBlock(original,five);assert.equal(original.shapes.length,1);assert.equal(collection.maxCells,5);assert.equal(collection.shapes.length,1);
 assert.equal(collectBlock(collection,l),collection);
 collection=collectBlock(collection,six);assert.equal(collection.maxCells,6);assert.ok(collection.shapes.every(s=>s.cells.length===6));
});
test('the game collects active/held shapes and excludes unseen queue entries',()=>{
 let state=newGame(random);assert.equal(state.collection.maxCells,4);assert.equal(state.collection.shapes.length,1);
 state=receiveAttack(state,8,44);assert.equal(state.collection.maxCells,4);
 state=act(state,'hold',random);assert.equal(state.active.cells.length,8);assert.equal(state.collection.maxCells,8);assert.equal(state.collection.shapes.length,1);
 state=forceDrop({...state,board:blank()},random);assert.equal(state.collection.maxCells,8);
 state=act(state,'hold',random);assert.equal(state.collection.shapes.length,1);
});
test('even a large piece blocked at spawn is retained as the ending candidate',()=>{
 let state=newGame(random);state=receiveAttack(state,9,12);const board=blank();const shape=state.incoming[0],spawnX=Math.floor((10-Math.max(...shape.cells.map(c=>c.x))-1)/2),cell=shape.cells[0];board[cell.y][spawnX+cell.x]='blue';
 state={...state,board,active:{...l,x:0,y:15}};state=forceDrop(state,random);assert.equal(state.status,'over');assert.equal(state.collection.maxCells,9);
});
test('Steam shape details round-trip exactly within 64 integers, with mirrors preserved',()=>{
 for(const block of [l,mirror,complexShape(20,random)]){
  const details=encodeDetails({lines:123,combo:9,level:25,block});assert.ok(details.length<=18);assert.ok(details.every(Number.isInteger));
  const decoded=decodeDetails(details);assert.equal(decoded.lines,123);assert.equal(shapeKey(decoded.block.cells),shapeKey(block.cells));assert.equal(decoded.block.color,block.color);
 }
 assert.deepEqual(decodeDetails([1,3,2,1]),{lines:3,combo:2,level:1});
 assert.notEqual(shapeKey(decodeDetails(encodeDetails({lines:1,combo:1,level:1,block:l})).block.cells),shapeKey(decodeDetails(encodeDetails({lines:1,combo:1,level:1,block:mirror})).block.cells));
});
test('invalid/disconnected/duplicate silhouettes and corrupt metadata are rejected',()=>{
 assert.equal(validBlock({...l,cells:[...l.cells.slice(0,3),l.cells[0]]}),false);
 assert.equal(validBlock({...l,cells:[{x:0,y:0},{x:1,y:0},{x:8,y:8},{x:9,y:8}]}),false);
 const valid=encodeDetails({lines:1,combo:1,level:1,block:l});assert.equal(decodeDetails([...valid,0]),null);
 const invalid=[...valid];invalid[8]=1024;assert.equal(decodeDetails(invalid),null);assert.equal(decodeDetails([999,0,0,1]),null);
});
test('local records and Steam submission retain the chosen block as score details',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const run={id:'chosen',score:1200,lines:12,combo:6,level:3,recordedAt:1,block:mirror};saveRun(storage,run);
 assert.deepEqual(loadRuns(storage)[0].block,mirror);let uploaded;
 await submitSteamRun({submit:async request=>{uploaded=request;return {changed:true,rank:1};},list:async()=>[]},run);
 assert.equal(uploaded.details[0],2);assert.equal(shapeKey(decodeDetails(uploaded.details).block.cells),shapeKey(mirror.cells));
});
test('selection blocks restart/exit and routes controller navigation before submission',()=>{
 const state={...newGame(random),status:'over'};let pending=true,index=0,confirmed=0,restarted=0,exited=0;
 state.collection={maxCells:4,shapes:[l,mirror]};
 const port={get state(){return state;},get selectionPending(){return pending;},get selectedBlockIndex(){return index;},act(){},pause(){},togglePause(){},restart(){restarted++;},selectBlock(i){index=i;},moveSelection(d){index=(index+d+2)%2;},confirmSelection(){pending=false;confirmed++;}};
 const input=createCanvasInput(port,()=>exited++);input.dispatch({type:'command',command:'exit'},0);assert.equal(exited,0);
 input.dispatch({type:'navigate',direction:1},500);assert.equal(index,1);assert.equal(confirmed,0);
 input.dispatch({type:'confirm'},501);assert.equal(confirmed,1);assert.equal(input.menuProgress(501),1);input.dispatch({type:'confirm'},502);assert.equal(restarted,1);
});
test('candidate pages remain reachable and inside phone/landscape viewports',()=>{
 for(const [width,height] of [[320,568],[390,844],[844,390],[568,320]])for(const count of [1,6,7,25])for(const selected of [0,count-1]){
  const layout=arenaLayout(width,height,'over',{count,selected});const picks=layout.targets.filter(t=>t.command==='pick-shape');
  assert.ok(picks.some(t=>t.selectionIndex===selected));assert.ok(picks.length<=6);
  for(const t of layout.targets){assert.ok(t.x>=0&&t.y>=0&&t.x+t.width<=width&&t.y+t.height<=height);if(!t.disabled)assert.equal(hitTest(layout.targets,t.x+t.width/2,t.y+t.height/2),t);}
 }
});
