import test from 'node:test';
import assert from 'node:assert/strict';
import { arenaLayout, hitTest, canvasPoint } from '../src/lib/services/canvas-layout.ts';
import { createCanvasInput } from '../src/lib/services/canvas-input.ts';
import { createCanvasHost } from '../src/lib/services/canvas-host.ts';
import { newGame, act, advance } from '../src/lib/services/game-rules.ts';

const sizes=[[1920,1080],[1280,720],[800,600],[390,844],[320,568],[844,390]];
test('canvas layouts fit the viewport with square board cells and usable hit regions',()=>{
 for(const [width,height] of sizes)for(const status of ['running','paused','over']){
  const l=arenaLayout(width,height,status);
  for(const r of [l.board,...l.stats,l.hold,l.next,...l.targets]){
   assert.ok(r.width>0&&r.height>0,`${width}x${height} ${JSON.stringify(r)}`);
   assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=width+1&&r.y+r.height<=height+1,`${width}x${height} ${JSON.stringify(r)}`);
  }
  assert.equal(l.board.height/l.board.width,2);
  for(const t of l.targets)if(!t.disabled)assert.equal(hitTest(l.targets,t.x+t.width/2,t.y+t.height/2),t);
 }
});
test('pointer coordinates are converted from CSS size to drawing coordinates',()=>{
 assert.deepEqual(canvasPoint({x:20,y:30,width:400,height:200},220,130,1280,720),{x:640,y:360});
 const l=arenaLayout(390,844,'running');
 assert.equal(hitTest(l.targets,-1,-1),undefined);
});
function port(){
 let state=newGame(()=>.5);let exited=0;
 const game={get state(){return state;},act(action){state=act(state,action,()=>.5);},togglePause(){if(state.status!=='over')state={...state,status:state.status==='running'?'paused':'running'};},pause(){if(state.status==='running')state={...state,status:'paused'};},restart(){state=newGame(()=>.5);}};
 return {game,input:createCanvasInput(game,()=>exited++),get exited(){return exited;}};
}
test('host input repeats held movement, releases sources independently and handles hold',()=>{
 const {game,input}=port();const x=game.state.active.x;
 input.dispatch({type:'press',source:'remote-left',action:'left'},0);assert.equal(game.state.active.x,x-1);
 input.tick(159);assert.equal(game.state.active.x,x-1);input.tick(160);assert.equal(game.state.active.x,x-2);
 input.dispatch({type:'press',source:'touch-step',action:'down'},170);const y=game.state.active.y;
 input.dispatch({type:'release',source:'remote-left'},180);input.tick(220);assert.equal(game.state.active.x,x-2);assert.equal(game.state.active.y,y+1);
 input.dispatch({type:'releaseAll'},230);input.tick(1000);assert.equal(game.state.active.y,y+1);
 input.dispatch({type:'press',source:'remote-hold',action:'hold'},1100);assert.ok(game.state.held);assert.ok(game.state.holdUsed);
 input.tick(5000);assert.ok(game.state.holdUsed);assert.equal(game.state.pieces,0);
});
test('pause, menu navigation, restart, exit and blur share one input path',()=>{
 const p=port(),{input,game}=p;
 input.dispatch({type:'confirm'},0);assert.equal(game.state.status,'paused');
 input.dispatch({type:'press',source:'late',action:'drop'},1);assert.equal(game.state.pieces,0);
 input.dispatch({type:'confirm'},500);assert.equal(game.state.status,'running');
 input.dispatch({type:'press',source:'left',action:'left'},501);input.blur();assert.equal(game.state.status,'paused');
 input.dispatch({type:'navigate',direction:1},1001);input.dispatch({type:'confirm'},1002);assert.equal(game.state.status,'running');assert.equal(game.state.score,0);
 input.dispatch({type:'command',command:'pause'},1003);input.dispatch({type:'navigate',direction:-1},1503);input.dispatch({type:'confirm'},1504);assert.equal(p.exited,1);
});
test('held inputs are cleared on automatic game-over transitions',()=>{
 let state={...newGame(()=>.5),status:'over'};
 const game={get state(){return state;},act(){throw Error('must not act');},togglePause(){},pause(){},restart(){state=newGame(()=>.5);}};
 const input=createCanvasInput(game,()=>{});input.dispatch({type:'press',source:'stale',action:'left'},0);input.tick(100);assert.equal(game.state.status,'over');
});
test('host owns the selected number of surfaces and cleans up hidden canvases and streams',()=>{
 const removed=[];const stops=[];const children=[];
 function canvas(){return {width:0,height:0,style:{},dataset:{},className:'',setAttribute(){},captureStream(fps){return {fps,getVideoTracks:()=>[],getTracks:()=>[{stop:()=>stops.push(true)}]};},remove(){removed.push(this);}};}
 const original=globalThis.document;globalThis.document={createElement:canvas};
 try{
  const local=canvas(),container={append:c=>children.push(c)};
  const host=createCanvasHost(local,container,4);assert.equal(host.surfaces.length,4);assert.equal(children.length,3);
  assert.equal(host.surfaces[0].canvas,local);assert.equal(children[0].dataset.playerId,'1');
  host.resize(1,390,844,2);assert.equal(children[0].width,390);assert.equal(children[0].height,844);assert.equal(children[0].style.width,'390px');assert.equal(children[0].style.height,'844px');
  host.resize(1,640,360);assert.equal(children[0].width,640);assert.equal(children[0].height,360);assert.equal(children[0].style.width,'640px');assert.equal(children[0].style.height,'360px');
  const stream=host.capture(1);assert.equal(stream.fps,30);assert.equal(host.capture(1),stream);
  assert.throws(()=>host.capture(4),RangeError);host.dispose();host.dispose();assert.equal(stops.length,1);assert.equal(removed.length,3);assert.throws(()=>host.capture(0));
  assert.throws(()=>createCanvasHost(local,container,0),RangeError);
 }finally{globalThis.document=original;}
});

test('captured canvas exposes game UI only, with no virtual direction or ABC targets',()=>{
 for(const [width,height] of [[320,568],[390,844],[844,390],[568,320],[768,1024],[1024,768]]){
  const running=arenaLayout(width,height,'running');
  assert.deepEqual(running.targets.map(t=>t.command),['pause']);
  const paused=arenaLayout(width,height,'paused');
  assert.deepEqual(paused.targets.map(t=>t.command),['resume','restart','exit']);
 }
});

test('menu opening rejects navigation, confirmation and pointer commands for 500ms',()=>{
 const {game,input}=port();
 input.dispatch({type:'confirm'},100);
 assert.equal(input.menuProgress(100),0);
 assert.equal(input.menuProgress(350),.5);
 for(const now of [101,350,599]){
  input.dispatch({type:'navigate',direction:1},now);
  input.dispatch({type:'confirm'},now);
  input.dispatch({type:'command',command:'restart'},now);
  assert.equal(game.state.status,'paused');assert.equal(input.menuIndex,0);
 }
 assert.equal(input.ready(600),true);
 input.dispatch({type:'confirm'},600);assert.equal(game.state.status,'running');
 input.dispatch({type:'press',source:'left',action:'left'},601);
 input.dispatch({type:'command',command:'pause'},610);
 input.dispatch({type:'release',source:'left'},620);
 input.dispatch({type:'releaseAll'},630);
 assert.equal(input.ready(1109),false);assert.equal(input.ready(1110),true);
});

test('automatic capture is capped at 30fps while only remote rendering is throttled before view creation',()=>{
 const original=globalThis.document,stops=[];
 const context=new Proxy({measureText:()=>({width:16})},{get(target,key){return target[key]??(()=>({addColorStop(){}}));}});
 function canvas(){return {width:0,height:0,style:{},dataset:{},getContext:()=>context,setAttribute(){},remove(){},captureStream:fps=>({fps,getTracks:()=>[{stop:()=>stops.push(true)}]})};}
 globalThis.document={createElement:canvas};let host;
 try{
  host=createCanvasHost(canvas(),{append(){}},4);const calls=[0,0,0,0],state=newGame(()=>.5),view=id=>{calls[id]++;return {state,mode:'versus',playerId:id,playerCount:4,menuIndex:0,bestScore:0,ghost:true};};
  const stream=host.capture(2,60);assert.equal(stream.fps,30);assert.equal(host.capture(2),stream);
  for(let i=0;i<60;i++)host.render(view,[0,1,2,3],[2,3],i*1000/60);
  assert.deepEqual(calls,[60,60,30,30]);
  host.resize(2,640,360);assert.equal(calls[2],31); // Resize repaints before returning.
  host.render(view,[2],[2],1000);assert.equal(calls[2],32);
  // A remote controller becoming local must immediately regain local rendering cadence.
  host.render(view,[2],[],1001);assert.equal(calls[2],33);
 }finally{host?.dispose();globalThis.document=original;}
 assert.equal(stops.length,1);
});

test('spectator game over keeps the board visible without result panels or menu hit regions',async()=>{
 const {renderArena}=await import('../src/lib/services/canvas-renderer.ts');
 const fills=[];const ctx=new Proxy({fillStyle:'',measureText:()=>({width:16}),fillRect(){fills.push(this.fillStyle);}},{get(target,key){return target[key]??(()=>({addColorStop(){}}));}});
 const state={...newGame({mode:'versus',seed:42}),status:'over'};
 const view={state,bestScore:0,ghost:true,mode:'versus',playerId:0,playerCount:4,menuIndex:0,localVersus:true,spectator:true,result:'LOSE',reducedMotion:true};
 const layout=renderArena(ctx,640,360,view);assert.deepEqual(layout.targets,[]);assert.ok(!fills.includes('#34233f'));
 fills.length=0;const normal=renderArena(ctx,640,360,{...view,spectator:false});assert.ok(normal.targets.length>0);assert.ok(fills.includes('#34233f'));
});
