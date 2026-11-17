import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, advance, receiveAttack } from '../src/lib/services/game-rules.ts';
import { transitionSounds } from '../src/lib/services/game-sounds.ts';
import { soundTones, createGameAudio } from '../src/lib/services/game-audio.ts';
const kinds=(before,after,action)=>transitionSounds(before,after,action).map(c=>c.kind);
test('accepted controls sound once; blocked controls, repeats, and automatic gravity stay quiet',()=>{
 const initial=newGame({seed:42});
 assert.deepEqual(kinds(initial,act(initial,'left'),'left'),['move']);
 assert.deepEqual(kinds(initial,act(initial,'rotate'),'rotate'),['rotate']);
 assert.deepEqual(kinds(initial,act(initial,'hold'),'hold'),['hold']);
 const held=act(initial,'hold');assert.deepEqual(kinds(held,act(held,'hold'),'hold'),[]);
 const wall={...initial,active:{...initial.active,x:0}};assert.deepEqual(kinds(wall,act(wall,'left'),'left'),[]);
 assert.deepEqual(kinds(initial,advance(initial,800)),[]);
 const paused={...initial,status:'paused'};assert.deepEqual(kinds(initial,paused),['pause']);assert.deepEqual(kinds(paused,initial),['resume']);assert.deepEqual(kinds(paused,act(paused,'drop'),'drop'),[]);
});
test('land, multi-line clears, chain combos and single-player losses use game outcomes',()=>{
 const before=newGame({seed:42});const drop=act(before,'drop');assert.deepEqual(kinds(before,drop,'drop'),['land']);
 const clear={...drop,lines:6,lastClear:6,combo:6,chain:1};assert.deepEqual(transitionSounds(before,clear,'drop'),[{kind:'land'},{kind:'clear',value:6}]);
 const combo={...clear,combo:9,chain:2};assert.deepEqual(transitionSounds(before,combo,'drop'),[{kind:'land'},{kind:'clear',value:6},{kind:'combo',value:9}]);
 assert.deepEqual(kinds(combo,{...combo,status:'over'}),['lose']);
 const versus={...combo,mode:'versus'};assert.deepEqual(kinds(versus,{...versus,status:'over'}),[]);
 assert.deepEqual(kinds(before,receiveAttack(before,10,42,1)),[]);
});
test('all patches are finite short envelopes, with capped six-line and long-combo pitches',()=>{
 for(const kind of ['move','rotate','hold','land','clear','combo','attack','pause','resume','start','win','lose','draw'])for(const value of [1,6,12,1000]){
  const tones=soundTones({kind,value});assert.ok(tones.length>0&&tones.length<=6);
  for(const t of tones){assert.ok(Number.isFinite(t.frequency)&&t.frequency>0&&t.frequency<20000);assert.ok(t.duration>.004&&t.duration<1);assert.ok(t.volume>0&&t.volume<=.2);assert.ok((t.at??0)+t.duration<1);}
 }
});
test('audio service is safe without a browser or an unlocked context',()=>{
 const audio=createGameAudio();audio.setVolume(.5);const player=audio.player(0);player.play({kind:'win'});assert.equal(player.capture(),null);player.stop();audio.unlock();audio.dispose();audio.unlock();player.play({kind:'start'});
});
