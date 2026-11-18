import test from 'node:test';import assert from 'node:assert/strict';
test('blocked canvas readback falls back to native text without aborting page/game initialization',async()=>{
 const {pixelText}=await import('../src/lib/services/pixel-art.ts?blocked-readback');
 const previous=globalThis.OffscreenCanvas,draws=[];let reads=0;
 class RestrictedCanvas{width=1;height=1;getContext(){return {measureText:()=>({actualBoundingBoxLeft:0,actualBoundingBoxRight:60,actualBoundingBoxAscent:12,actualBoundingBoxDescent:3,width:60}),fillText(){},getImageData(){reads++;throw new DOMException('Readback blocked','SecurityError');}};}}
 try{globalThis.OffscreenCanvas=RestrictedCanvas;const ctx={font:'16px monospace',fillStyle:'#fff',textBaseline:'middle',fillText:(...args)=>draws.push(args)};
  assert.equal(pixelText(ctx,'싱글플레이',1.4,10.6),false);assert.deepEqual(draws,[['싱글플레이',1,11]]);assert.equal(pixelText(ctx,'VS',2,12),false);assert.equal(draws.length,2);assert.equal(reads,1);
 }finally{if(previous===undefined)delete globalThis.OffscreenCanvas;else globalThis.OffscreenCanvas=previous;}
});

test('empty readback for nonempty labels keeps native text visible instead of caching an invisible glyph',async()=>{
 const {pixelText:render}=await import('../src/lib/services/pixel-art.ts?empty-readback');const previous=globalThis.OffscreenCanvas;let reads=0,draws=0;
 class EmptyCanvas{width=1;height=1;getContext(){return {measureText:()=>({actualBoundingBoxLeft:0,actualBoundingBoxRight:50,actualBoundingBoxAscent:12,actualBoundingBoxDescent:3,width:50}),fillText(){},getImageData(){reads++;return {data:new Uint8ClampedArray(4)};},putImageData(){throw Error('must not cache empty glyph');}};}}
 try{globalThis.OffscreenCanvas=EmptyCanvas;const ctx={font:'16px monospace',fillStyle:'#fff',textBaseline:'middle',fillText:()=>draws++};assert.equal(render(ctx,'메뉴',0,0),false);assert.equal(render(ctx,'메뉴',0,0),false);assert.equal(reads,1);assert.equal(draws,2);
 }finally{if(previous===undefined)delete globalThis.OffscreenCanvas;else globalThis.OffscreenCanvas=previous;}
});
