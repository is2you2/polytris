import test from 'node:test';import assert from 'node:assert/strict';
import {renderArena} from '../src/lib/services/canvas-renderer.ts';import {newGame} from '../src/lib/services/game-rules.ts';import {createCanvasHost} from '../src/lib/services/canvas-host.ts';import {remoteResolution} from '../src/lib/services/remote-media.ts';
function context(){const labels=[];const ctx=new Proxy({}, {get:(t,key)=>key==='fillText'?value=>labels.push(value):key==='createLinearGradient'||key==='createRadialGradient'?()=>({addColorStop(){}}):t[key]??(()=>{}),set(t,k,v){t[k]=v;return true;}});return {ctx,labels};}
test('pre-match stream shows a lobby rather than a board/result menu and has no game hit targets',()=>{
 for(const [w,h] of [[640,360],[360,640],[426,266]]){
  const {ctx,labels}=context();const state={...newGame({seed:1}),status:'over'};
  const layout=renderArena(ctx,w,h,{state,lobby:{mode:'versus',playerId:1,connected:2,capacity:4},mode:'versus',localVersus:true,humanPlayers:true,playerId:1,playerCount:2,bestScore:0,ghost:true,menuIndex:0});
  assert.ok(labels.includes('POLYTRIS'));assert.ok(labels.includes('VS · P2'));assert.ok(labels.includes('2 / 4'));assert.deepEqual(layout.targets,[]);assert.ok(!labels.includes('SCORE'));
 }
});
test('multiplayer host can use exactly the participant raster budget with source-sized DOM',()=>{
 const {ctx}=context(),canvas={style:{},dataset:{},getContext:()=>ctx},host=createCanvasHost(canvas,{},1,remoteResolution);
 for(const [w,h,dpr] of [[1920,1080,1],[1280,800,1],[390,844,3],[3840,2160,2]]){
  host.resize(0,w,h,dpr);const expected=remoteResolution(w,h,dpr);assert.equal(canvas.width,expected.width);assert.equal(canvas.height,expected.height);assert.ok(Math.max(canvas.width,canvas.height)<=640);assert.equal(canvas.style.width,expected.width+'px');assert.equal(canvas.style.height,expected.height+'px');
 }
 host.dispose();
});
