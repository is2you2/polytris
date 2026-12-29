import {forceDrop} from '../src/lib/services/game-rules.ts';
import test from 'node:test';
import {tr} from '../src/lib/services/i18n.ts';
import assert from 'node:assert/strict';
import { newGame, act, receiveAttack } from '../src/lib/services/game-rules.ts';
import { createAttackEffects } from '../src/lib/services/attack-effects.ts';
import { attackNoticeLayout, renderAttackNotice } from '../src/lib/services/canvas-attack.ts';
import { arenaLayout } from '../src/lib/services/canvas-layout.ts';
import { ATTACK_TAUNTS, attackTaunt } from '../src/lib/services/attack-taunts.ts';
import { duelResolution } from '../src/lib/services/canvas-resolution.ts';

test('attack feedback starts on activation, retains its sender, and does not repeat on movement',()=>{
 const effects=createAttackEffects(),base=newGame({mode:'versus',seed:42}),queued=receiveAttack(base,8,7,1);
 effects.consume(base,queued);assert.equal(effects.current,null);assert.equal(queued.incoming[0].attackFrom,1);
 const active=forceDrop(queued);effects.consume(queued,active);
 assert.equal(effects.current.from,1);assert.equal(effects.current.cells,8);const id=effects.current.id;
 effects.tick(100);const moved=act(active,'right');effects.consume(active,moved);assert.equal(effects.current.id,id);assert.equal(effects.current.age,100);
 effects.tick(1600);assert.equal(effects.current,null);
 assert.throws(()=>receiveAttack(base,8,7,64),RangeError);assert.equal(receiveAttack(base,8,7,63).incoming[0].attackFrom,63);
});
test('holding an attack preserves the sender without replaying its introduction',()=>{
 const effects=createAttackEffects();let state=forceDrop(receiveAttack(newGame({mode:'versus',seed:42}),5,7,1));
 const stored=act(state,'hold');effects.consume(state,stored);assert.equal(stored.held.attackFrom,1);assert.equal(effects.current,null);
 state=forceDrop(stored);const retrieved=act(state,'hold');effects.consume(state,retrieved);assert.equal(retrieved.active.attackFrom,1);assert.equal(effects.current,null);
 const normal=forceDrop(retrieved);effects.consume(retrieved,normal);assert.equal(effects.current,null);
});
test('short portrait layouts reserve space for the CPU board above the footer',()=>{
 for(const width of [280,300,320,360,390,480,540])for(const height of [280,300,320,360,400,440,480,540,568,640,844,960]){
  if(height<width&&width>=560)continue;
  const l=arenaLayout(width,height,'running',undefined,false,true),r=l.opponent;assert.ok(r);
  assert.ok(r.x>=0&&r.x>=l.board.x+l.board.width+4&&r.x+r.width<=width&&r.y+r.height<=l.footerY-8,JSON.stringify({width,height,r,footer:l.footerY}));
  assert.ok(l.hold.y+l.hold.height<l.next.y);assert.ok(l.notifications.y+l.notifications.height<=r.y-20);
 }
 for(const [w,h] of [[600,600],[480,480],[320,480],[720,1280]]){const size=duelResolution(w,h);assert.ok(size.width*size.height<=960*540);}
});
test('attack bubbles fit their playfield and show the source and taunt',()=>{
 const labels=[];const ctx=new Proxy({}, {get(target,key){if(key==='fillText')return value=>labels.push(value);return target[key]??(()=>{});},set(target,key,value){target[key]=value;return true;}});
 for(const width of [50,90,140,200,320]){
  const b={x:10,y:40,width,height:width*2},r=attackNoticeLayout(b);assert.ok(r.x>=b.x&&r.x+r.width<=b.x+b.width&&r.y>=b.y);
 }
 renderAttackNotice(ctx,{x:0,y:0,width:220,height:440},{id:1,age:0,duration:1600,from:1,cells:8},0,true,false);
 assert.ok(labels.includes('CPU → YOU'));assert.ok(labels.includes(tr('이거나 먹어라!')));
});

test('an empty hold that draws a fresh incoming attack still introduces it',()=>{
 const effects=createAttackEffects(),before=receiveAttack(newGame({mode:'versus',seed:42}),5,7,1);
 const after=act(before,'hold');effects.consume(before,after);assert.ok(after.active.garbage);assert.equal(effects.current.from,1);
});
test('taunts rotate without adjacent repeats or touching gameplay randomness',()=>{
 assert.equal(new Set(ATTACK_TAUNTS.map(t=>t.text)).size,ATTACK_TAUNTS.length);
 for(let id=1;id<20;id++)assert.notEqual(attackTaunt(id).text,attackTaunt(id+1).text);
 assert.equal(attackTaunt(1).text,'이거나 먹어라!');assert.equal(attackTaunt(2).text,'선물 받아라!');
});
