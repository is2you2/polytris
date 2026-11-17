import test from 'node:test';import assert from 'node:assert/strict';
import {createRemoteInputSender,createRemoteInputReceiver,validInputSnapshot,INPUT_LEASE_MS} from '../src/lib/services/remote-input.ts';
import {remoteResolution,STREAM_FPS} from '../src/lib/services/remote-media.ts';
const press=(button,source=button)=>({type:'press',source,button}),release=(button,source=button)=>({type:'release',source,button});
function fixture(){const messages=[],sender=createRemoteInputSender(),receiver=createRemoteInputReceiver(m=>messages.push(m));return {messages,sender,receiver};}
test('a lost press packet and reordered release still deliver a short tap exactly once',()=>{
 const f=fixture();f.sender.consume(press('a'));const old=f.sender.snapshot();f.sender.consume(release('a'));const latest=f.sender.snapshot();
 assert.equal(f.receiver.consume(latest,100),true);assert.deepEqual(f.messages,[press('a','remote-a'),release('a','remote-a')]);
 assert.equal(f.receiver.consume(old,120),false);assert.equal(f.receiver.consume(latest,130),false);assert.equal(f.messages.length,2);
});
test('lease expiration releases held movement; snapshots rearm movement but never repeat held drop',()=>{
 const f=fixture();f.sender.consume(press('left'));f.sender.consume(press('a'));f.receiver.consume(f.sender.snapshot(),0);f.receiver.tick(INPUT_LEASE_MS+1);assert.equal(f.messages.at(-1).type,'releaseAll');
 f.messages.length=0;f.receiver.consume(f.sender.snapshot(),400);assert.deepEqual(f.messages,[press('left','remote-left')]);
 f.sender.consume({type:'releaseAll'});f.receiver.consume(f.sender.snapshot(),420);assert.equal(f.messages.at(-1).type,'release');
});
test('multiple devices holding one logical button do not double-trigger and releases preserve the other source',()=>{
 const f=fixture();f.sender.consume(press('left','keyboard'));f.sender.consume(press('left','pad'));f.sender.consume(release('left','keyboard'));const snapshot=f.sender.snapshot();assert.equal(snapshot.presses[2],1);assert.equal(snapshot.held,1<<2);f.receiver.consume(snapshot,0);assert.equal(f.messages.length,1);
 f.sender.consume(release('left','pad'));f.receiver.consume(f.sender.snapshot(),10);assert.equal(f.messages.at(-1).type,'release');
});
test('malformed and stale counters are rejected, while a burst after loss is coalesced to one fresh action',()=>{
 const f=fixture();for(const value of [null,{}, {type:'input',seq:1,held:999,presses:Array(8).fill(0)}, {type:'input',seq:NaN,held:0,presses:Array(8).fill(0)}])assert.equal(validInputSnapshot(value),false);
 for(let i=0;i<300;i++){f.sender.consume(press('a'));f.sender.consume(release('a'));}
 const latest=f.sender.snapshot();f.receiver.consume(latest,1);assert.equal(f.messages.length,2);
 assert.equal(f.receiver.consume({...latest,seq:latest.seq+1,presses:Array(8).fill(0)},2),false);
});
test('a replacement controller has a new receiver and can act without inheriting old counters',()=>{
 const f=fixture();f.sender.consume(press('a'));f.receiver.consume(f.sender.snapshot(),0);f.receiver.release();
 const replacement=fixture();replacement.sender.consume(press('a'));assert.equal(replacement.receiver.consume(replacement.sender.snapshot(),1),true);assert.equal(replacement.messages.length,1);
});
test('original stream dimensions preserve viewports within a 1080p allocation budget',()=>{
 assert.equal(STREAM_FPS,60);assert.deepEqual(remoteResolution(1280,720),{width:1280,height:720});assert.deepEqual(remoteResolution(390,844),{width:390,height:844});
 for(const [w,h] of [[1920,1080],[390,844],[844,390],[7680,160],[160,7680],[320,480],[7680,7680]]){const r=remoteResolution(w,h);assert.ok(r.width%2===0&&r.height%2===0);assert.ok(r.width*r.height<=1920*1080);assert.ok(r.width>=160&&r.height>=160);}
});

test('a later heartbeat never replays a tap that is already too old',()=>{
 const f=fixture();f.sender.consume(press('a'),0);f.sender.consume(release('a'),10);
 assert.equal(f.receiver.consume(f.sender.snapshot(400),400),true);assert.deepEqual(f.messages,[]);
 f.sender.consume(press('a'),410);f.sender.consume(release('a'),420);f.receiver.consume(f.sender.snapshot(430),430);assert.equal(f.messages.length,2);
});
