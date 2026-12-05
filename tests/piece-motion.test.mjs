import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, ghostY, dimensions } from '../src/lib/services/game-rules.ts';
import { createPieceMotion } from '../src/lib/services/piece-motion.ts';
import { renderArena } from '../src/lib/services/canvas-renderer.ts';

test('rotation starts at the old geometry, finishes quickly, and never changes game state',()=>{
 for(const action of ['rotate','rotateBack']){
  const motion=createPieceMotion(),before=newGame(()=>.5),snapshot=structuredClone(before);
  const after=act(before,action,()=>.5);motion.consume(before,after,action);
  const r=motion.rotation,old=dimensions(before.active.cells),next=dimensions(after.active.cells);
  assert.equal(r.angle,action==='rotate'?-Math.PI/2:Math.PI/2);
  assert.equal(after.active.x+next.width/2+r.offsetX,before.active.x+old.width/2);
  assert.equal(after.active.y+next.height/2+r.offsetY,before.active.y+old.height/2);
  assert.deepEqual(before,snapshot);
  motion.tick(140);assert.equal(motion.rotation,null);
 }
});
test('blocked rotations produce no animation and hard drops retain the landing geometry',()=>{
 const motion=createPieceMotion(),before=newGame(()=>.5);
 motion.consume(before,before,'rotate');assert.equal(motion.rotation,null);
 const after=forceDrop(before,()=>.5);motion.consume(before,after,'drop');
 assert.equal(motion.drops[0].piece.y,ghostY(before));
 assert.equal(motion.drops[0].distance,ghostY(before)-before.active.y);
 assert.deepEqual(motion.drops[0].piece.cells,before.active.cells);
 motion.tick(460);assert.equal(motion.drops.length,0);
 motion.clear();assert.equal(motion.rotation,null);
});
test('canvas renders rotation, drop, and clear timelines in both motion settings',()=>{
 const ctx=new Proxy({}, {get(target,key){
  if((key==='createLinearGradient'||key==='createRadialGradient'))return ()=>({addColorStop(){}});
  if(key==='measureText')return text=>({width:text.length*6});
  return target[key]??(()=>{});
 },set(target,key,value){target[key]=value;return true;}});
 const before=newGame(()=>.5),motion=createPieceMotion(),after=act(before,'rotate',()=>.5);motion.consume(before,after,'rotate');
 const dropped=forceDrop(after,()=>.5);motion.consume(after,dropped,'drop');
 const event={id:dropped.pieces,rows:[{y:19,colors:Array(10).fill('mint')}],count:1,combo:1,chain:1,scoreGain:100,levelBefore:1,levelAfter:1,attackCells:0};
 for(const reducedMotion of [false,true])for(const age of [0,80,160,280,400,800]){
  renderArena(ctx,800,600,{state:dropped,bestScore:0,ghost:true,mode:'single',playerId:0,playerCount:1,menuIndex:0,rotation:motion.rotation,drops:motion.drops.map(d=>({...d,age})),effects:[{event,age,duration:1650}],reducedMotion});
 }
});

test('drop footprint merges stacked tiles into one span per column',async()=>{
 const {dropFootprint}=await import('../src/lib/services/piece-motion.ts');
 const piece={x:3,y:12,color:'mint',cells:[{x:0,y:0},{x:0,y:1},{x:0,y:2},{x:1,y:2},{x:2,y:2}]};
 assert.deepEqual(dropFootprint(piece),[{x:0,top:0,bottom:2},{x:1,top:2,bottom:2},{x:2,top:2,bottom:2}]);
});
