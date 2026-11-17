import test from 'node:test';
import assert from 'node:assert/strict';
import { pixelPolygon, pixelLine } from '../src/lib/services/pixel-art.ts';
import { canvasResolution, canvasPresentation } from '../src/lib/services/canvas-resolution.ts';
import { arenaLayout } from '../src/lib/services/canvas-layout.ts';
test('rotated polygons and diagonal effects use integer pixel spans only',()=>{
 const spans=[];const ctx={fillRect:(...rect)=>spans.push(rect)};
 pixelPolygon(ctx,[{x:2.4,y:1.7},{x:14.8,y:5.1},{x:10.9,y:17.2},{x:-1.3,y:11.1}]);
 pixelLine(ctx,.2,1.8,12.7,10.1);
 assert.ok(spans.length>20);
 for(const rect of spans){assert.ok(rect.every(Number.isInteger));assert.ok(rect[2]>0);assert.equal(rect[3],1);}
});
test('display enlargement maps each source pixel to an integer physical square',()=>{
 for(const ratio of [1,1.25,1.5,2,3])for(const [width,height] of [[1366,768],[1920,1080],[390,844],[844,390]]){
  const bitmap=canvasResolution(width,height),display=canvasPresentation(width,height,ratio,bitmap);
  assert.ok(Number.isInteger(display.scale)&&display.scale>=1);
  assert.ok(Math.abs(display.width*ratio/bitmap.width-display.scale)<1e-8);
  assert.ok(Math.abs(display.height*ratio/bitmap.height-display.scale)<1e-8);
  assert.ok(display.left>=0&&display.top>=0);
  assert.ok(display.left+display.width<=width+.001&&display.top+display.height<=height+.001);
  assert.ok(Math.abs(display.left*ratio-Math.round(display.left*ratio))<1e-8);
 }
});
test('playfield cells and panel rectangles align to the bitmap grid',()=>{
 for(const [w,h] of [[960,540],[720,540],[390,844],[320,568],[844,390]]){
  const layout=arenaLayout(w,h,'running');assert.ok(Number.isInteger(layout.board.width/10));
  for(const rect of [layout.board,...layout.stats,layout.hold,layout.next,...layout.targets])assert.ok([rect.x,rect.y,rect.width,rect.height].every(Number.isInteger));
 }
});
