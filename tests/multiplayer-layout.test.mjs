import test from 'node:test';import assert from 'node:assert/strict';
import {arenaLayout,opponentPreviewRects,coopPreviewPanels} from '../src/lib/services/canvas-layout.ts';
import {renderArena} from '../src/lib/services/canvas-renderer.ts';
import {renderChatOverlay,wrapChatText,CHAT_OVERLAY_MS} from '../src/lib/services/canvas-chat.ts';
import {newGame} from '../src/lib/services/game-rules.ts';
import {createCanvasHost} from '../src/lib/services/canvas-host.ts';
const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
function context(){const labels=[],paints=[],transforms=[],target={globalAlpha:1};const ctx=new Proxy(target,{get(t,key){if(key==='fillText')return value=>labels.push(value);if(key==='fillRect')return (...r)=>paints.push({r,alpha:t.globalAlpha});if(key==='setTransform')return (...values)=>transforms.push(values);if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});return t[key]??(()=>{});},set(t,key,v){t[key]=v;return true;}});return {ctx,labels,paints,transforms};}
test('one to three opponent boards fit the right gutter without moving the centered local board',()=>{
 for(const [w,h] of [[960,540],[640,360],[480,270],[270,480],[220,480],[390,844],[844,390],[200,300]])for(const rows of [24,28,32])for(let count=1;count<=3;count++){
  const l=arenaLayout(w,h,'running',undefined,false,true,rows,rows),rects=opponentPreviewRects(l,count,rows);assert.equal(rects.length,count);assert.equal(l.board.x+l.board.width/2,w/2);assert.ok(l.hold.x>=l.board.x+l.board.width);assert.ok(l.next.x>=l.board.x+l.board.width);
  for(let i=0;i<rects.length;i++){const r=rects[i];assert.ok(r.x>=0&&r.y>=20&&r.x+r.width<=w&&r.y+r.height<=h);assert.ok(!overlap(r,l.board));assert.ok(!overlap({...r,y:r.y-20,height:r.height+20},l.hold));assert.ok(!overlap({...r,y:r.y-20,height:r.height+20},l.next),JSON.stringify({w,h,rows,count,r,next:l.next}));for(let j=i+1;j<rects.length;j++)assert.ok(!overlap({...r,y:r.y-20,height:r.height+20},{...rects[j],y:rects[j].y-20,height:rects[j].height+20}));}
 }
});
test('human network views contain all three opponent labels and temporary chat in the stream',()=>{
 const {ctx,labels}=context(),state=newGame({mode:'versus',seed:42,rows:28});const l=renderArena(ctx,960,540,{state,mode:'versus',localVersus:true,humanPlayers:true,playerId:0,playerCount:4,heading:'YOU',bestScore:0,ghost:true,menuIndex:0,opponents:[1,2,3].map(playerId=>({playerId,state})),chat:[{from:2,text:'안녕하세요',age:100}]});assert.equal(l.opponents.length,3);for(const label of ['P2','P3','P4'])assert.ok(labels.includes(label));assert.ok(labels.some(t=>t.includes('안녕하세요')));
});
test('chat fades inside the stacked board, wraps safely, and expires without keeping old messages',()=>{
 const {ctx,labels,paints}=context(),board={x:200,y:8,width:180,height:504};renderChatOverlay(ctx,board,[{from:0,text:'<script>hello</script>',age:200},{from:1,text:'오래된 이야기',age:CHAT_OVERLAY_MS+1}]);assert.ok(labels.some(t=>t.includes('<script>')));assert.ok(!labels.some(t=>t.includes('오래된')));assert.ok(paints.every(p=>p.alpha>0&&p.alpha<1));assert.ok(paints.every(p=>p.r[0]>=board.x&&p.r[1]>=board.y&&p.r[1]+p.r[3]<=board.y+board.height));assert.ok(wrapChatText('긴 이야기를 아주 길게 '.repeat(40),100,14).length<=3);
 const count=labels.length;renderChatOverlay(ctx,board,[{from:0,text:'사라질 말',age:CHAT_OVERLAY_MS}]);assert.equal(labels.length,count);
});
test('host bitmap and DOM dimensions use the restored local resolution budget',()=>{
 const {ctx}=context(),canvas={width:0,height:0,style:{},dataset:{},getContext:()=>ctx};const host=createCanvasHost(canvas,{append(){}},1);
 for(const [w,h] of [[1280,720],[1920,1080],[1934,1076],[390,844]]){
  host.resize(0,w,h);const surface=host.surfaces[0];assert.ok(surface.width*surface.height<=960*540);assert.equal(canvas.width,surface.width);assert.equal(canvas.height,surface.height);assert.equal(canvas.style.width,`${surface.width}px`);assert.equal(canvas.style.height,`${surface.height}px`);
  host.render(()=>({state:newGame({seed:42}),bestScore:0,ghost:true,mode:'single',playerId:0,playerCount:1,menuIndex:0}));assert.equal(surface.layout.width,surface.width);
 }
 host.dispose();
});

test('320-edge streams retain complete pause, result and paged block-selection menus',()=>{
 const state=newGame({mode:'versus',seed:42,rows:28});state.collection.shapes=Array.from({length:8},()=>state.active);
 for(const [width,height] of [[480,270],[270,480],[220,480],[320,180],[180,320],[146,320]])for(const status of ['paused','over'])for(const selectionPending of [false,true]){
  const {ctx}=context(),layout=renderArena(ctx,width,height,{state:{...state,status},mode:'versus',localVersus:true,humanPlayers:true,playerId:1,playerCount:2,bestScore:0,ghost:true,menuIndex:0,selectionPending,selectedBlockIndex:0});
  for(const target of layout.targets)assert.ok(target.width>0&&target.height>0&&target.x>=0&&target.y>=0&&target.x+target.width<=width+.01&&target.y+target.height<=height+.01,JSON.stringify({width,height,status,target}));
 }
});

test('co-op draws only the observed player hold/next, without other controller previews',()=>{
 const {ctx,labels}=context(),state=newGame({mode:'coop',seed:2,rows:24});renderArena(ctx,960,540,{state,mode:'coop',localVersus:true,humanPlayers:true,playerId:0,playerCount:2,bestScore:0,ghost:false,menuIndex:0,coopPlayers:[0,1].map(playerId=>({playerId,state,waiting:false,ghostY:10}))});
 assert.equal(labels.filter(s=>/^(H|HOLD)$/.test(s)).length,1,JSON.stringify(labels));assert.equal(labels.filter(s=>/^(N|NEXT)$/.test(s)).length,1);assert.ok(labels.includes('P2'));
});

test('shared local co-op exposes a hold and next panel for each local controller only',()=>{
 const state=newGame({mode:'coop',seed:2,rows:24});
 for(const ids of [[0,1],[0,2,3],[0,1,2,3]]){
  const {ctx,labels}=context();const layout=renderArena(ctx,960,540,{state,mode:'coop',localCoopPlayers:ids,localVersus:true,humanPlayers:true,playerId:0,playerCount:4,bestScore:0,ghost:false,menuIndex:0,coopPlayers:[0,1,2,3].map(playerId=>({playerId,state:{...state,held:state.next[playerId%state.next.length]},waiting:false,ghostY:10}))});
  assert.equal(labels.filter(s=>/^(H|HOLD)$/.test(s)).length,ids.length);assert.equal(labels.filter(s=>/^(N|NEXT)$/.test(s)).length,ids.length);
  const panels=coopPreviewPanels(layout,ids);for(const panel of panels)for(const rect of [panel.heading,panel.hold,panel.next]){assert.ok(rect.width>0&&rect.height>0);assert.ok(!overlap(rect,layout.board));assert.ok(rect.x>=0&&rect.x+rect.width<=layout.width&&rect.y>=0&&rect.y+rect.height<=layout.height);}
 }
 for(const [width,height] of [[960,540],[540,960],[640,360],[360,640],[480,270]])for(const ids of [[0,1],[0,1,2],[0,1,2,3]]){
  const layout=arenaLayout(width,height,'running',undefined,false,false,32,32,ids.length*6),panels=coopPreviewPanels(layout,ids),rects=panels.flatMap(p=>[p.heading,p.hold,p.next]);
  for(let i=0;i<rects.length;i++){assert.ok(rects[i].width>0&&rects[i].height>0);assert.ok(rects[i].y+rects[i].height<=height);for(let j=i+1;j<rects.length;j++)assert.ok(!overlap(rects[i],rects[j]));}
 }
});
