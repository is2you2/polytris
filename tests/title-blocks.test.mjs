import test from 'node:test';
import assert from 'node:assert/strict';
import {createTitleBlocks} from '../src/lib/services/title-blocks.ts';
import {seededRandom} from '../src/lib/services/game-random.ts';

test('random title pieces grow by adjacent cells, hold, fall, and independently choose the next size',()=>{
 const animation=createTitleBlocks(seededRandom(123)),targets=[];let start=0;
 for(let round=0;round<100;round++){
  const target=animation.frame(start).target;targets.push(target);assert.ok(target>=4&&target<=12);
  let previous=[];
  for(let count=1;count<=target;count++){
   const frame=animation.frame(start+(count-1)*300);assert.equal(frame.target,target);assert.equal(frame.count,count);assert.equal(frame.phase,'grow');
   assert.deepEqual(frame.cells.slice(0,-1),previous);
   const added=frame.cells.at(-1);if(previous.length)assert.ok(previous.some(cell=>Math.abs(cell.x-added.x)+Math.abs(cell.y-added.y)===1));
   previous=frame.cells;
  }
  const held=animation.frame(start+target*300+100);assert.equal(held.phase,'hold');assert.equal(held.count,target);
  const dropped=animation.frame(start+target*300+550+425);assert.equal(dropped.phase,'fall');assert.equal(dropped.fall,.5);assert.deepEqual(dropped.cells,previous);
  start+=target*300+550+850;
 }
 assert.deepEqual([...new Set(targets)].sort((a,b)=>a-b),[4,5,6,7,8,9,10,11,12]);
 assert.ok(targets.some((target,i)=>i>0&&target<targets[i-1]));
});
