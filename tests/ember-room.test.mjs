import test from 'node:test';import assert from 'node:assert/strict';import ts from 'typescript';import {readFileSync} from 'node:fs';
const source=ts.transpileModule(readFileSync(new URL('../src/lib/services/ember-room-engine.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {createEmberRoomEngine}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
function fixture(){const host=[],out=[];let config={iceServers:[]};const engine=createEmberRoomEngine('abcdef123456','versus',4,m=>host.push(structuredClone(m)),(peer,m)=>out.push({peer,m:structuredClone(m)}),()=>config,['http://ember/pwa/?room=abcdef123456']);return {engine,host,out,setConfig(value){config=value;engine.updateConfiguration();}};}
test('anonymous players receive independent slots, shared match seed and replacement generations',()=>{
 const f=fixture();f.engine.receive('one',{type:'join'});f.engine.receive('two',{type:'join'});f.engine.receive('three',{type:'join'});
 assert.deepEqual(f.out.filter(e=>e.m.type==='joined').map(e=>e.m.playerId),[1,2,3]);f.engine.receive(undefined,{type:'start'});assert.deepEqual(f.engine.room.match.playerIds,[0,1,2,3]);
 const seeds=f.out.filter(e=>e.m.type==='match-start').map(e=>e.m.match.seed);assert.equal(new Set(seeds).size,1);
 f.engine.left('two');f.engine.receive('replacement',{type:'join'});const joined=f.out.findLast(e=>e.peer==='replacement'&&e.m.type==='joined').m;assert.equal(joined.playerId,2);assert.equal(joined.generation,2);
 const n=f.host.length;f.engine.receive('two',{type:'remote-control',control:{type:'viewer-ready'}});assert.equal(f.host.length,n);
});
test('host authority, valid signaling targets, ICE removal and local/computer claims are enforced',()=>{
 const f=fixture();f.engine.receive('one',{type:'join'});f.engine.receive('one',{type:'start'});assert.equal(f.engine.room.match,null);
 f.engine.receive(undefined,{type:'claim-local',playerId:2,requestId:'1'});assert.equal(f.engine.room.slots[2].owner,'local');
 f.engine.receive(undefined,{type:'configure-computer',playerId:3,level:'normal',requestId:'2'});assert.equal(f.engine.room.slots[3].owner,'computer');
 f.engine.receive(undefined,{type:'signal',to:1,generation:1,signal:{type:'offer',sdp:'offer'}});assert.equal(f.out.at(-1).m.signal.sdp,'offer');
 f.engine.receive('one',{type:'signal',generation:1,signal:{type:'answer',sdp:'answer'}});assert.equal(f.host.at(-1).from,1);
 f.setConfig({iceServers:[{urls:'stun:example.com'}]});f.setConfig({iceServers:[]});assert.deepEqual(f.out.at(-1).m.rtcConfiguration.iceServers,[]);
 f.engine.receive('one',{type:'chat',text:'hi'});assert.equal(f.host.at(-1).text,'hi');
});
