import test from 'node:test';import assert from 'node:assert/strict';
import {arenaLayout,opponentPreviewRects} from '../src/lib/services/canvas-layout.ts';
import {renderArena} from '../src/lib/services/canvas-renderer.ts';
import {renderChatOverlay,wrapChatText,CHAT_OVERLAY_MS} from '../src/lib/services/canvas-chat.ts';
import {newGame} from '../src/lib/services/game-rules.ts';
import {createCanvasHost} from '../src/lib/services/canvas-host.ts';
const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
function context(){const labels=[],paints=[],transforms=[],target={globalAlpha:1};const ctx=new Proxy(target,{get(t,key){if(key==='fillText')return value=>labels.push(value);if(key==='fillRect')return (...r)=>paints.push({r,alpha:t.globalAlpha});if(key==='setTransform')return (...values)=>transforms.push(values);if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});return t[key]??(()=>{});},set(t,key,v){t[key]=v;return true;}});return {ctx,labels,paints,transforms};}
test('one to three opponent boards fit the right gutter without moving the centered local board',()=>{
 for(const [w,h] of [[960,540],[640,360],[390,844],[844,390],[200,300]])for(const rows of [24,28,32])for(let count=1;count<=3;count++){
  const l=arenaLayout(w,h,'running',undefined,false,true,rows,rows),rects=opponentPreviewRects(l,count,rows);assert.equal(rects.length,count);assert.equal(l.board.x+l.board.width/2,w/2);
  for(let i=0;i<rects.length;i++){const r=rects[i];assert.ok(r.x>=0&&r.y>=20&&r.x+r.width<=w&&r.y+r.height<=h);assert.ok(!overlap(r,l.board));for(let j=i+1;j<rects.length;j++)assert.ok(!overlap({...r,y:r.y-20,height:r.height+20},{...rects[j],y:rects[j].y-20,height:rects[j].height+20}));}
 }
});
test('human network views contain all three opponent labels and temporary chat in the stream',()=>{
 const {ctx,labels}=context(),state=newGame({mode:'versus',seed:42,rows:28});const l=renderArena(ctx,960,540,{state,mode:'versus',localVersus:true,humanPlayers:true,playerId:0,playerCount:4,heading:'YOU',bestScore:0,ghost:true,menuIndex:0,opponents:[1,2,3].map(playerId=>({playerId,state})),chat:[{from:2,text:'안녕하세요',age:100}]});assert.equal(l.opponents.length,3);for(const label of ['P2','P3','P4'])assert.ok(labels.includes(label));assert.ok(labels.some(t=>t.includes('안녕하세요')));
});
test('chat fades inside the stacked board, wraps safely, and expires without keeping old messages',()=>{
 const {ctx,labels,paints}=context(),board={x:200,y:8,width:180,height:504};renderChatOverlay(ctx,board,[{from:0,text:'<script>hello</script>',age:200},{from:1,text:'오래된 이야기',age:CHAT_OVERLAY_MS+1}]);assert.ok(labels.some(t=>t.includes('<script>')));assert.ok(!labels.some(t=>t.includes('오래된')));assert.ok(paints.every(p=>p.alpha>0&&p.alpha<1));assert.ok(paints.every(p=>p.r[0]>=board.x&&p.r[1]>=board.y&&p.r[1]+p.r[3]<=board.y+board.height));assert.ok(wrapChatText('긴 이야기를 아주 길게 '.repeat(40),100,14).length<=3);
 const count=labels.length;renderChatOverlay(ctx,board,[{from:0,text:'사라질 말',age:CHAT_OVERLAY_MS}]);assert.equal(labels.length,count);
});
test('original capture uses native source dimensions with integer pixel scaling and logical hit targets',()=>{
 const {ctx,transforms}=context(),canvas={width:0,height:0,style:{},dataset:{},getContext:()=>ctx};const host=createCanvasHost(canvas,{append(){}},1);
 for(const [w,h] of [[1280,720],[1920,1080],[1934,1076],[390,844]]){host.resizeOriginal(0,w,h);const s=host.surfaces[0];assert.equal(canvas.width,w);assert.equal(canvas.height,h);assert.equal(canvas.style.width,`${w}px`);assert.equal(canvas.style.height,`${h}px`);assert.ok(Number.isInteger(s.scale));assert.ok(s.renderWidth*s.scale<=s.width&&s.renderHeight*s.scale<=s.height);}
 host.resizeOriginal(0,1280,720);const state=newGame({seed:42});host.render(()=>({state,bestScore:0,ghost:true,mode:'single',playerId:0,playerCount:1,menuIndex:0}));assert.equal(host.surfaces[0].layout.width,640);assert.deepEqual(transforms.at(-1),[2,0,0,2,0,0]);host.resize(0,640,360);assert.equal(host.surfaces[0].scale,1);host.dispose();
});

test('320-edge streams retain complete pause, result and paged block-selection menus',()=>{
 const state=newGame({mode:'versus',seed:42,rows:28});state.collection.shapes=Array.from({length:8},()=>state.active);
 for(const [width,height] of [[320,180],[180,320],[146,320]])for(const status of ['paused','over'])for(const selectionPending of [false,true]){
  const {ctx}=context(),layout=renderArena(ctx,width,height,{state:{...state,status},mode:'versus',localVersus:true,humanPlayers:true,playerId:1,playerCount:2,bestScore:0,ghost:true,menuIndex:0,selectionPending,selectedBlockIndex:0});
  for(const target of layout.targets)assert.ok(target.width>0&&target.height>0&&target.x>=0&&target.y>=0&&target.x+target.width<=width+.01&&target.y+target.height<=height+.01,JSON.stringify({width,height,status,target}));
 }
});
