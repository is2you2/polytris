import test from 'node:test';
import assert from 'node:assert/strict';
import { canvasResolution, duelResolution, canvasPresentation } from '../src/lib/services/canvas-resolution.ts';
import { arenaLayout, canvasPoint, hitTest } from '../src/lib/services/canvas-layout.ts';
import { renderClearEffects } from '../src/lib/services/canvas-effects.ts';

test('canvas resolution is capped, even, and preserves viewport proportions without DPR expansion',()=>{
 assert.deepEqual(canvasResolution(3840,2160),{width:960,height:540});
 assert.deepEqual(canvasResolution(1080,1920),{width:540,height:960});
 for(const [w,h] of [[1920,1080],[1280,720],[800,600],[390,844],[320,568],[844,390],[2560,1080]]){
  const size=canvasResolution(w,h);assert.equal(size.width%2,0);assert.equal(size.height%2,0);
  assert.ok(size.width*size.height<=960*540);
  assert.ok(Math.abs(size.width/size.height-w/h)<.015);
  const layout=arenaLayout(size.width,size.height,'paused');
  for(const target of layout.targets){
   const logical={x:target.x+target.width/2,y:target.y+target.height/2};
   const point=canvasPoint({x:0,y:0,width:w,height:h},logical.x*w/size.width,logical.y*h/size.height,size.width,size.height);
   assert.equal(hitTest(layout.targets,point.x,point.y),target);
  }
 }
 assert.throws(()=>canvasResolution(0,720),RangeError);
});
test('clear notices show short titles, distinguish multi-clears and combos, and omit XP and score',()=>{
 const text=[];
 const ctx=new Proxy({}, {get(target,key){if(key==='fillText')return value=>text.push(value);if(key==='createLinearGradient')return ()=>({addColorStop(){}});return target[key]??(()=>{});},set(target,key,value){target[key]=value;return true;}});
 const board={x:0,y:0,width:200,height:400};
 const event={id:1,rows:[{y:19,colors:Array(10).fill('mint')}],count:2,combo:8,chain:3,scoreGain:1000,levelBefore:1,levelAfter:1,attackCells:10};
 renderClearEffects(ctx,board,[{event,age:100,duration:1900}],true);
 assert.deepEqual([...new Set(text)],['8 COMBO','DOUBLE!']);
 text.length=0;
 renderClearEffects(ctx,board,[{event:{...event,chain:1},age:100,duration:1900}],true);
 assert.deepEqual([...new Set(text)],['DOUBLE!']);
 text.length=0;
 renderClearEffects(ctx,board,[{event,age:1200,duration:1900}],true);
 // Text is fully transparent after 1 second; particles can finish independently.
 assert.equal(text.some(value=>value.includes('XP')||value.includes('1000')),false);
});

test('versus fills ordinary and fractional-DPI displays while keeping integer pixels and the stream budget',()=>{
 for(const [width,height] of [[1280,720],[1366,768],[800,600],[390,844],[600,600]])for(const ratio of [1,1.25,1.5,2,3]){
  const size=duelResolution(width,height,ratio),display=canvasPresentation(width,height,ratio,size);
  assert.ok(size.width*size.height<=960*540);
  assert.ok(display.width>=width*.985&&display.height>=height*.985,JSON.stringify({width,height,ratio,size,display}));
  assert.ok(Number.isInteger(display.scale));
 }
 for(const [width,height] of [[1280,720],[1366,768],[800,600]]){
  const size=duelResolution(width,height),display=canvasPresentation(width,height,1,size),panel=arenaLayout(Math.floor(size.width/2),size.height,'running',undefined,true);
  assert.ok(panel.board.height*display.scale>=height*.65);
 }
});

test('ultrawide versus result menus remain inside the lower logical height',()=>{
 const size=duelResolution(3840,1080);
 for(const status of ['paused','over']){
  const layout=arenaLayout(size.width/2,size.height,status,undefined,true);
  assert.ok(layout.menu.y>=0&&layout.menu.y+layout.menu.height<=size.height);
  for(const target of layout.targets)assert.ok(target.y>=0&&target.y+target.height<=size.height);
 }
});
