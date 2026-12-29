import test from 'node:test';import assert from 'node:assert/strict';
import { defaultPlayers, defaultKeyboards, assignDevice, validPlayers } from '../src/lib/services/local-controls.ts';
import { createLocalInput } from '../src/lib/services/local-input.ts';
import { createVersusMatch } from '../src/lib/services/computer-match.ts';
import { newGame, act, receiveAttack, adjustExperience, gameDifficulty } from '../src/lib/services/game-rules.ts';
const key=(code,extra={})=>({code,repeat:false,shiftKey:false,altKey:false,ctrlKey:false,metaKey:false,preventDefault(){},...extra});
const pad=(index,pressed=[],axes=[0,0])=>({index,connected:true,buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i)})),axes});
function fixture(){let config={keyboards:defaultKeyboards(),players:defaultPlayers()};const messages=[];let count=4;const input=createLocalInput(()=>config,(player,message)=>messages.push({player,...message}),()=>count);input.sync();messages.length=0;return {input,messages,get config(){return config;},set config(v){config=v;},set count(n){count=n;}};}
test('two keyboard profiles route simultaneously to their assigned players without cross-input',()=>{
 const f=fixture();f.input.keydown(key('ArrowLeft'));f.input.keydown(key('KeyD'));f.input.keydown(key('KeyF'));f.input.keydown(key('ArrowLeft',{repeat:true}));
 assert.deepEqual(f.messages.map(m=>[m.player,m.type,m.button]),[[0,'press','left'],[1,'press','right'],[1,'press','a']]);
 f.input.keyup(key('ArrowLeft'));assert.equal(f.messages.at(-1).player,0);assert.equal(f.messages.at(-1).type,'release');assert.ok(f.input.buttons(1).has('right'));
});
test('up to four pads route by Gamepad.index, including sparse browser arrays and disconnection',()=>{
 const f=fixture();f.config.players.forEach((p,i)=>p.gamepad=i);f.input.sync();f.messages.length=0;
 f.input.poll([pad(3,[0]),null,pad(1,[0]),pad(0,[0]),pad(2,[0])]);
 assert.deepEqual(f.messages.map(m=>[m.player,m.source,m.button]),[[0,'pad-0-a','a'],[1,'pad-1-a','a'],[2,'pad-2-a','a'],[3,'pad-3-a','a']]);
 f.messages.length=0;f.input.poll([pad(3,[0]),pad(0,[0]),pad(2,[0])]);assert.deepEqual(f.messages.map(m=>[m.player,m.type]),[[1,'release']]);assert.ok(f.input.buttons(0).has('a'));
 f.messages.length=0;f.input.poll([pad(0,[0]),pad(1,[1]),pad(2,[0]),pad(3,[0])]);assert.equal(f.messages[0].player,1);assert.equal(f.messages[0].button,'b');
});
test('reassigning devices swaps owners and releases old sources; only two keyboards are assignable',()=>{
 const f=fixture();f.input.keydown(key('ArrowLeft'));f.config={...f.config,players:assignDevice(f.config.players,2,'keyboard',0)};f.input.sync();assert.ok(f.messages.some(m=>m.player===0&&m.type==='releaseAll'));assert.equal(f.config.players[0].keyboard,null);assert.equal(f.config.players[2].keyboard,0);assert.ok(validPlayers(f.config.players));
 f.messages.length=0;f.input.keydown(key('ArrowRight'));assert.equal(f.messages[0].player,2);
 const invalid=assignDevice(f.config.players,3,'keyboard',2);assert.equal(invalid,f.config.players);
 f.config.players=assignDevice(f.config.players,1,'gamepad',0);assert.equal(f.config.players[0].gamepad,null);assert.equal(f.config.players[1].gamepad,0);
 const duplicate=defaultPlayers();duplicate[1].gamepad=0;assert.equal(validPlayers(duplicate),false);
});
test('pad bindings are player specific and modifier release/blur cannot leave stuck movement',()=>{
 const f=fixture();f.config.players[1].gamepad=1;f.config.players[1].bindings.a=[['button:4','button:5']];f.config.keyboards[0].left='Shift+ArrowLeft';f.input.poll([pad(1,[4,5])]);assert.equal(f.messages.at(-1).player,1);assert.equal(f.messages.at(-1).button,'a');
 f.input.keydown(key('ArrowLeft',{shiftKey:true}));f.input.keydown(key('KeyD'));f.input.keyup(key('ShiftLeft'));assert.ok(!f.input.buttons(0).has('left'));assert.ok(f.input.buttons(1).has('right'));assert.ok(f.input.buttons(1).has('a'));
 f.count=1;f.input.sync();assert.ok(f.messages.some(m=>m.player===1&&m.type==='releaseAll'));assert.equal(f.input.buttons(1).size,0);
});
const player=state=>({state,act(a){this.state=act(this.state,a);},adjustExperience(d){this.state=adjustExperience(this.state,d);},receive(c,s,f,e){this.state=receiveAttack(this.state,c,s,f,e);},end(){this.state={...this.state,status:'over'};}});
test('four local players remain alive after one elimination, target survivors and agree on the winner',()=>{
 const players=Array.from({length:4},()=>player(newGame({mode:'versus',seed:42,rows:28}))),match=createVersusMatch(players,42);
 players[1].end();assert.equal(match.resolve(),null);assert.equal(match.results,null);
 const a=players[0].state;a.lines=50;a.attackEvent={id:1,lines:2,combo:2,cells:7};match.resolve();assert.equal(players[1].state.incoming.length,0);assert.equal(players[2].state.incoming.length,1);assert.equal(gameDifficulty(players[2].state).experience,50);assert.equal(gameDifficulty(players[0].state).experience,50);
 players[0].end();assert.equal(match.resolve(),null);players[3].end();match.resolve();assert.deepEqual(match.results,['LOSE','LOSE','WIN','LOSE']);
});
test('human local arenas render a playfield and human sender labels, never the LAN waiting view',async()=>{
 const {renderArena}=await import('../src/lib/services/canvas-renderer.ts');const labels=[],rects=[];
 const ctx=new Proxy({}, {get(target,key){if(key==='fillText')return t=>labels.push(t);if(key==='fillRect')return (...r)=>rects.push(r);if(key==='createLinearGradient')return ()=>({addColorStop(){}});return target[key]??(()=>{});},set(target,key,value){target[key]=value;return true;}});
 const state=newGame({mode:'versus',seed:42,rows:28});renderArena(ctx,640,360,{state,mode:'versus',localVersus:true,humanPlayers:true,heading:'P4',playerId:3,playerCount:4,bestScore:0,ghost:true,menuIndex:0,attack:{id:1,age:100,duration:1600,from:2,cells:8,experience:50}});
 assert.ok(rects.length>280);assert.ok(labels.includes('P4'));assert.ok(labels.includes('P3 · +50 XP'));assert.ok(!labels.some(t=>t.includes('준비 중')||t.includes('CPU')));
});

test('Ember all-pad selection excludes pads claimed by another local controller',()=>{
 const f=fixture();f.config.players[0].gamepad=-1;f.config.players[1].gamepad=1;f.input.sync();f.messages.length=0;f.input.poll([pad(0,[0]),pad(1,[1])]);
 assert.ok(f.messages.some(m=>m.player===0&&m.source==='pad-0-a'));assert.ok(f.messages.some(m=>m.player===1&&m.source==='pad-1-b'));assert.equal(f.messages.some(m=>m.player===0&&m.source.startsWith('pad-1-')),false);
});

test('local input never accepts a fifth player even with oversized caller profiles',()=>{
 const players=Array.from({length:6},(_,i)=>({...defaultPlayers()[0],keyboard:null,gamepad:i})),messages=[];
 const input=createLocalInput(()=>({keyboards:defaultKeyboards(),players}),(player,message)=>messages.push({player,...message}),()=>8);
 input.poll(Array.from({length:6},(_,i)=>pad(i,[0])));input.press(4,'fifth','a');input.press(5,'sixth','a');input.press(1.5,'fractional','a');
 assert.deepEqual(messages.filter(m=>m.type==='press').map(m=>m.player),[0,1,2,3]);input.releaseAll();assert.ok(messages.every(m=>m.player>=0&&m.player<4));
 assert.equal(assignDevice(players,4,'gamepad',7),players);
});
