import test from 'node:test';
import { newGame } from '../src/lib/services/game-rules.ts';
import assert from 'node:assert/strict';
import { arenaLayout } from '../src/lib/services/canvas-layout.ts';
import { notificationSlots, notificationOpacity, highestStackRow } from '../src/lib/services/notification-layout.ts';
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
   for(const r of [l.sidebar,l.hold,l.next,...l.stats,...l.targets,...(l.opponent?[l.opponent]:[])]){
    assert.ok(!overlap(l.board,r),JSON.stringify({w,h,ratio,versus,rows,board:l.board,r}));
    assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=size.width&&r.y+r.height<=size.height);
   }
  }
 }
});
test('simultaneous notices stay in the upper playfield without overlapping each other',()=>{
 for(const [width,height] of [[960,540],[640,360],[400,300],[390,844],[320,480],[200,300]]){
  const rows=chooseBoardRows(width,height,true),l=arenaLayout(width,height,'running',undefined,false,true,rows),slots=notificationSlots(l.notifications,{pressure:true,attack:true,combo:true}),rects=Object.values(slots);
  for(let i=0;i<rects.length;i++){
   const r=rects[i];assert.ok(r&&r.x>=l.board.x&&r.x+r.width<=l.board.x+l.board.width);assert.ok(r.y+r.height<=l.notifications.y+l.notifications.height);assert.ok(!overlap(r,l.opponent));
   for(let j=i+1;j<rects.length;j++)assert.ok(!overlap(r,rects[j]));
  }
 }
});
test('unframed notices fade their text without painting a background',()=>{
 const paints=[],fills=[];const ctx=new Proxy({globalAlpha:1},{get(target,key){if(key==='fillRect')return (...rect)=>{fills.push(rect);paints.push(target.globalAlpha);};if(key==='fillText')return ()=>paints.push(target.globalAlpha);return target[key]??(()=>{});},set(target,key,value){target[key]=value;return true;}});
 const board={x:200,y:8,width:180,height:504},rail={x:390,y:8,width:128,height:200};
 renderAttackNotice(ctx,board,{id:1,age:100,duration:1600,from:1,cells:8},0,true,false,rail,.25);
 renderAttackPressure(ctx,board,{queued:2,limit:2,remainingMs:2000},{...rail,height:52},.25);
 renderClearNotice(ctx,rail,[{age:100,duration:1900,event:{count:2,combo:8,chain:2,levelBefore:1,levelAfter:1}}],false,.25);
 assert.ok(paints.length>=7);assert.equal(fills.length,1);assert.equal(fills[0][3],2);assert.ok(paints.every(alpha=>alpha>0&&alpha<=.25));assert.ok(paints.some(alpha=>alpha<=.35));
});

test('opacity follows the landing cells rather than stack height or the ghost visibility setting',()=>{
 const state=newGame({seed:42,rows:28}),board={x:100,y:10,width:200,height:560},notice={x:106,y:18,width:188,height:60};
 state.active={cells:[{x:0,y:0},{x:1,y:0},{x:0,y:1},{x:1,y:1}],color:'mint',x:4,y:0};
 assert.equal(notificationOpacity(notice,board,state),1);
 // A tall stack at the side leaves the current landing area clear.
 for(let y=3;y<28;y++)state.board[y][0]='mint';
 assert.equal(notificationOpacity(notice,board,state),1);
 for(let y=3;y<28;y++)state.board[y][4]='mint';
 assert.equal(notificationOpacity(notice,board,state),.25);
 state.active.x=7;assert.equal(notificationOpacity(notice,board,state),1);
 state.active.x=4;
 const rightNotice={x:260,y:18,width:30,height:60};
 assert.equal(notificationOpacity(rightNotice,board,state),1);
});

test('notices follow the highest column surface with a two-cell gap and stay within the board',()=>{
 const state=newGame({seed:42,rows:28}),board={x:100,y:10,width:200,height:560},rail={x:106,y:18,width:188,height:200};
 const active={pressure:false,attack:false,combo:true};
 const empty=notificationSlots(rail,active,{board,state}).combo;
 assert.equal(highestStackRow(state),28);assert.equal(empty.y+empty.height,board.y+board.height-40);
 for(let x=0;x<10;x++)for(let y=14+x%2*2;y<28;y++)state.board[y][x]='mint';
 assert.equal(highestStackRow(state),14);
 const middle=notificationSlots(rail,active,{board,state}).combo;
 assert.equal(middle.y+middle.height,board.y+14*20-40);assert.ok(middle.y<empty.y);
 // A single taller column raises the entire group; empty/short columns cannot dilute it.
 state.board[8][9]='pink';assert.equal(highestStackRow(state),8);
 const peak=notificationSlots(rail,active,{board,state}).combo;
 assert.equal(peak.y+peak.height,board.y+8*20-40);assert.ok(peak.y<middle.y);
 // Near the ceiling, only the screen-edge clamp may push the group down.
 state.board[1][0]='cyan';
 const ceiling=notificationSlots(rail,active,{board,state}).combo;assert.equal(ceiling.y,board.y+8);

 for(let y=0;y<28;y++)state.board[y].fill('mint');
 const top=notificationSlots(rail,{pressure:true,attack:true,combo:true},{board,state});
 const rects=Object.values(top);assert.equal(rects[0].y,board.y+8);
 for(const r of rects)assert.ok(r.y>=board.y&&r.y+r.height<=board.y+board.height);
 for(let i=1;i<rects.length;i++)assert.ok(rects[i].y>=rects[i-1].y+rects[i-1].height);
});
