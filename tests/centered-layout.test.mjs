import test from 'node:test';
import assert from 'node:assert/strict';
import { arenaLayout } from '../src/lib/services/canvas-layout.ts';
import { notificationSlots } from '../src/lib/services/notification-layout.ts';
import { chooseBoardRows } from '../src/lib/services/board-profile.ts';
import { duelResolution } from '../src/lib/services/canvas-resolution.ts';
import { renderAttackNotice } from '../src/lib/services/canvas-attack.ts';
import { renderAttackPressure } from '../src/lib/services/canvas-pressure.ts';
import { renderClearNotice } from '../src/lib/services/canvas-effects.ts';
const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
test('local playfield is centered in the complete viewport with symmetric outside UI gutters',()=>{
 for(const [w,h] of [[1920,1080],[1280,720],[800,600],[390,844],[360,844],[320,480],[600,600],[568,320]])for(const ratio of [1,1.25,2]){
  const size=duelResolution(w,h,ratio),rows=chooseBoardRows(size.width,size.height,true);
  for(const versus of [false,true]){
   const l=arenaLayout(size.width,size.height,'running',undefined,false,versus,rows);
   assert.equal(l.board.x+l.board.width/2,size.width/2);
   for(const r of [l.sidebar,l.hold,l.next,...l.stats,...l.targets,l.notifications,...(l.opponent?[l.opponent]:[])]){
    assert.ok(!overlap(l.board,r),JSON.stringify({w,h,ratio,versus,rows,board:l.board,r}));
    assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=size.width&&r.y+r.height<=size.height);
   }
  }
 }
});
test('simultaneous countdown, attack and combo notices fit their rail without touching each other or the board',()=>{
 for(const [width,height] of [[960,540],[640,360],[400,300],[390,844],[320,480],[200,300]]){
  const rows=chooseBoardRows(width,height,true),l=arenaLayout(width,height,'running',undefined,false,true,rows),slots=notificationSlots(l.notifications,{pressure:true,attack:true,combo:true}),rects=Object.values(slots);
  for(let i=0;i<rects.length;i++){
   const r=rects[i];assert.ok(r&&!overlap(l.board,r));assert.ok(r.y+r.height<=l.notifications.y+l.notifications.height);assert.ok(!overlap(r,l.opponent));
   for(let j=i+1;j<rects.length;j++)assert.ok(!overlap(r,rects[j]));
  }
 }
});
test('notice cards use translucent backing and readable translucent text',()=>{
 const paints=[];const ctx=new Proxy({globalAlpha:1},{get(target,key){if(key==='fillRect'||key==='fillText')return ()=>paints.push(target.globalAlpha);return target[key]??(()=>{});},set(target,key,value){target[key]=value;return true;}});
 const board={x:200,y:8,width:180,height:504},rail={x:390,y:8,width:128,height:200};
 renderAttackNotice(ctx,board,{id:1,age:100,duration:1600,from:1,cells:8},0,true,false,rail);
 renderAttackPressure(ctx,board,{queued:2,limit:2,remainingMs:2000},{...rail,height:52});
 renderClearNotice(ctx,rail,[{age:100,duration:1900,event:{count:2,combo:8,chain:2,levelBefore:1,levelAfter:1}}],false);
 assert.ok(paints.length>10);assert.ok(paints.every(alpha=>alpha>0&&alpha<1));assert.ok(paints.some(alpha=>alpha<=.35));
});
