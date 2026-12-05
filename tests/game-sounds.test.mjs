import {forceDrop} from '../src/lib/services/game-rules.ts';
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
 const paused={...initial,status:'paused'};assert.deepEqual(kinds(initial,paused),['pause']);assert.deepEqual(kinds(paused,initial),['resume']);assert.deepEqual(kinds(paused,forceDrop(paused),'drop'),[]);
});
test('land, multi-line clears, chain combos and single-player losses use game outcomes',()=>{
 const before=newGame({seed:42});const drop=forceDrop(before);assert.deepEqual(kinds(before,drop,'drop'),['land']);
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

test('remote audio keeps a silent capture clock between effects and releases it on disposal',()=>{
 const old=globalThis.window,oldContext=globalThis.AudioContext,clocks=[],tracks=[],destinations=[];
 const node=()=>({connect(){},disconnect(){}});
 class Context{
  currentTime=0;state='running';destination={};
  createGain(){return {...node(),gain:{value:1,setTargetAtTime(){}}};}
  createWaveShaper(){return node();}
  createMediaStreamDestination(){const track={stopped:0,stop(){this.stopped++;}},destination={stream:{getTracks:()=>[track]}};tracks.push(track);destinations.push(destination);return destination;}
  createConstantSource(){const clock={offset:{value:1},started:0,stopped:0,disconnected:0,connect(to){this.target=to;},start(){this.started++;},stop(){this.stopped++;},disconnect(){this.disconnected++;}};clocks.push(clock);return clock;}
  close(){return Promise.resolve();}
 }
 globalThis.window={AudioContext:Context};globalThis.AudioContext=Context;let audio;
 try{audio=createGameAudio();const player=audio.player(1),stream=player.capture();assert.equal(player.capture(),stream);assert.equal(clocks.length,1);const clock=clocks[0];assert.equal(clock.offset.value,0);assert.equal(clock.target,destinations[0]);assert.equal(clock.started,1);player.stop();assert.equal(clock.stopped,0);audio.dispose();assert.equal(clock.stopped,1);assert.equal(clock.disconnected,1);assert.equal(tracks[0].stopped,1);}
 finally{audio?.dispose();if(old===undefined)delete globalThis.window;else globalThis.window=old;if(oldContext===undefined)delete globalThis.AudioContext;else globalThis.AudioContext=oldContext;}
});
