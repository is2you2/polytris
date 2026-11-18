import test from 'node:test';import assert from 'node:assert/strict';
import {createRasterCache,boardRasterId} from '../src/lib/services/raster-cache.ts';
function fixture(budget=1600){const surfaces=[],paints=[],blits=[];const cache=createRasterCache(budget,(width,height)=>{const surface={width,height},ctx={};surfaces.push(surface);return {surface,ctx};});return {cache,surfaces,paints,blits,ctx:{drawImage:(...args)=>blits.push(args)},paint:()=>paints.push(true)};}
test('unchanged content shares a raster across screens and locations; size changes repaint',()=>{
 const f=fixture();assert.equal(f.cache.draw(f.ctx,'grid',10,10,f.paint,5,8),true);f.cache.draw(f.ctx,'grid',10,10,f.paint,20,30);assert.equal(f.paints.length,1);assert.equal(f.blits.length,2);assert.equal(f.blits[0][0],f.blits[1][0]);assert.deepEqual(f.blits[1].slice(1),[20,30]);
 f.cache.draw(f.ctx,'grid',20,10,f.paint);assert.equal(f.paints.length,2);assert.equal(f.cache.bytes,1200);
});
test('bounded cache releases least recently used images and disposal releases the rest',()=>{
 const f=fixture(800);for(const key of ['a','b','a','c'])f.cache.draw(f.ctx,key,10,10,f.paint);
 assert.equal(f.cache.size,2);assert.equal(f.cache.bytes,800);assert.equal(f.surfaces[0].width,10);assert.equal(f.surfaces[1].width,0);
 f.cache.draw(f.ctx,'b',10,10,f.paint);assert.equal(f.paints.length,4);f.cache.clear();assert.equal(f.cache.bytes,0);assert.ok(f.surfaces.every(s=>s.width===0));
});
test('unsupported or oversized layers fall back without retaining a failed image',()=>{
 const ctx={drawImage(){throw Error('No raster expected');}},cache=createRasterCache(400,()=>null);
 assert.equal(cache.draw(ctx,'missing',10,10,()=>{}),false);assert.equal(cache.draw(ctx,'oversized',100,100,()=>{}),false);assert.equal(cache.size,0);
});
test('miniature board identity survives movement and changes when settled tiles change',()=>{
 const board=[[null]],moved={board,active:{x:1}};assert.equal(boardRasterId(board),boardRasterId(moved.board));assert.notEqual(boardRasterId(board),boardRasterId([['mint']]));
});
