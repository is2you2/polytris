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
 const l=arenaLayout(390,844,'running',true);assert.ok(l.targets.find(t=>t.command==='hold').disabled);
 assert.equal(hitTest(l.targets,-1,-1),undefined);
 const circle=l.targets.find(t=>t.command==='drop');assert.equal(hitTest([circle],circle.x,circle.y),undefined);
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
 input.dispatch({type:'confirm'},2);assert.equal(game.state.status,'running');
 input.dispatch({type:'press',source:'left',action:'left'},3);input.blur();assert.equal(game.state.status,'paused');
 input.dispatch({type:'navigate',direction:1},4);input.dispatch({type:'confirm'},5);assert.equal(game.state.status,'running');assert.equal(game.state.score,0);
 input.dispatch({type:'command',command:'pause'},6);input.dispatch({type:'navigate',direction:-1},7);input.dispatch({type:'confirm'},8);assert.equal(p.exited,1);
});
test('held inputs are cleared on automatic game-over transitions',()=>{
 let state={...newGame(()=>.5),status:'over'};
 const game={get state(){return state;},act(){throw Error('must not act');},togglePause(){},pause(){},restart(){state=newGame(()=>.5);}};
 const input=createCanvasInput(game,()=>{});input.dispatch({type:'press',source:'stale',action:'left'},0);input.tick(100);assert.equal(input.activeActions(200).size,0);
});
test('host owns the selected number of surfaces and cleans up hidden canvases and streams',()=>{
 const removed=[];const stops=[];const children=[];
 function canvas(){return {width:0,height:0,dataset:{},className:'',setAttribute(){},captureStream(fps){return {fps,getTracks:()=>[{stop:()=>stops.push(true)}]};},remove(){removed.push(this);}};}
 const original=globalThis.document;globalThis.document={createElement:canvas};
 try{
  const local=canvas(),container={append:c=>children.push(c)};
  const host=createCanvasHost(local,container,4);assert.equal(host.surfaces.length,4);assert.equal(children.length,3);
  assert.equal(host.surfaces[0].canvas,local);assert.equal(children[0].dataset.playerId,'1');
  host.resize(1,390,844,2,true);assert.equal(host.surfaces[1].touchControls,true);assert.equal(host.surfaces[0].touchControls,false);assert.equal(children[0].width,780);assert.equal(children[0].height,1688);
  const stream=host.capture(1);assert.equal(stream.fps,30);assert.equal(host.capture(1),stream);
  assert.throws(()=>host.capture(4),RangeError);host.dispose();host.dispose();assert.equal(stops.length,1);assert.equal(removed.length,3);assert.throws(()=>host.capture(0));
  assert.throws(()=>createCanvasHost(local,container,0),RangeError);
 }finally{globalThis.document=original;}
});

test('touch pads overlay the game, anchor START at top center and follow aspect ratio',()=>{
 for(const [width,height] of [[320,568],[390,844],[844,390],[568,320],[768,1024],[1024,768]]){
  const l=arenaLayout(width,height,'running',false,true);
  assert.equal(l.touchControls,true);assert.equal(l.landscape,width>height);
  for(const t of l.targets){
   assert.ok(t.overlay);assert.ok(t.x>=0&&t.y>=0&&t.x+t.width<=width&&t.y+t.height<=height);
   assert.equal(hitTest(l.targets,t.x+t.width/2,t.y+t.height/2),t);
  }
  const start=l.targets.find(t=>t.command==='pause');assert.equal(start.label,'START');assert.equal(start.x+start.width/2,width/2);assert.ok(start.y<height*.1);
  const left=l.targets.find(t=>t.command==='left'),right=l.targets.find(t=>t.command==='hold');
  assert.ok(left.x<width/3);assert.ok(right.x>width*2/3);
  if(height>=width){assert.ok(left.y>height*.65);assert.ok(right.y>height*.65);assert.ok(l.board.y+l.board.height>left.y);}
  else{assert.ok(left.x<width*.1);assert.ok(right.x+right.width>width*.9);}
  const paused=arenaLayout(width,height,'paused',false,true);
  assert.ok(paused.targets.every(t=>!t.overlay));assert.ok(paused.targets.every(t=>['resume','restart','exit'].includes(t.command)));
 }
});
