import test from 'node:test';import assert from 'node:assert/strict';
import {dpadDirections,createTouchDpad} from '../src/lib/services/touch-dpad.ts';
test('round D-pad has eight sectors, a neutral center, and only adjacent diagonal directions',()=>{
 for(const [x,y,want]of [[50,0,['up']],[100,0,['up','right']],[100,50,['right']],[100,100,['down','right']],[50,100,['down']],[0,100,['down','left']],[0,50,['left']],[0,0,['up','left']],[50,50,[]],[54,52,[]]])assert.deepEqual(dpadDirections(x,y,100,100),want);
 assert.deepEqual(dpadDirections(10,10,0,100),[]);assert.deepEqual(dpadDirections(NaN,10,100,100),[]);
});
test('sliding into a diagonal preserves held movement, and each finger releases only its own sources',()=>{
 const held=new Map(),events=[],pad=createTouchDpad({press:(source,direction)=>{held.set(source,direction);events.push(['press',direction]);},release:source=>{events.push(['release',held.get(source)]);held.delete(source);}});
 pad.update(1,0,50,100,100);pad.update(1,0,0,100,100);assert.deepEqual(events,[['press','left'],['press','up']]);
 pad.update(1,0,0,100,100);assert.equal(events.length,2);pad.update(2,0,50,100,100);pad.release(1);assert.deepEqual([...held.values()],['left']);
 pad.update(2,50,50,100,100);assert.equal(held.size,0);pad.update(3,100,100,100,100);pad.releaseAll();assert.equal(held.size,0);
});
