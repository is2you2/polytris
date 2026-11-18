import test from 'node:test';import assert from 'node:assert/strict';
import {configureRealtimeHost,configureRealtimeReceiver,minimizeReceiverDelay,limitVideoSenders,remoteResolution,STREAM_FPS,VIDEO_BITRATE} from '../src/lib/services/remote-media.ts';
test('host sends exactly the actual media tracks with an unreliable input channel',()=>{
 const tracks=[{kind:'video'},{kind:'audio'}],stream={getTracks:()=>tracks},sent=[];
 const input={};const pc={addTransceiver:(track,options)=>sent.push({track,options}),createDataChannel:(name,options)=>{assert.equal(name,'input');assert.deepEqual(options,{ordered:false,maxRetransmits:0});return input;}};
 assert.equal(configureRealtimeHost(pc,stream),input);assert.equal(sent.length,2);assert.equal(sent[0].track,tracks[0]);assert.equal(tracks[0].contentHint,'motion');for(const value of sent)assert.deepEqual(value.options,{direction:'sendonly',streams:[stream]});
});
test('video receives minimum jitter hints while audio preserves browser defaults',()=>{
 const receivers=[];configureRealtimeReceiver({addTransceiver:(kind,options)=>{assert.equal(options.direction,'recvonly');const receiver={jitterBufferTarget:99,playoutDelayHint:99};receivers.push({kind,receiver});return {receiver};}});
 assert.deepEqual(receivers.map(v=>v.kind),['video','audio']);for(const {kind,receiver}of receivers){assert.equal(receiver.jitterBufferTarget,kind==='video'?0:99);assert.equal(receiver.playoutDelayHint,kind==='video'?0:99);}
 const unsupported={};Object.defineProperty(unsupported,'jitterBufferTarget',{set(){throw Error('unsupported');}});assert.doesNotThrow(()=>minimizeReceiverDelay(unsupported));
});
test('remote raster preserves orientation budget rather than client physical size',()=>{
 for(const [w,h] of [[1920,1080],[3840,2160],[1280,720]])assert.deepEqual(remoteResolution(w,h),{width:640,height:360});
 assert.deepEqual(remoteResolution(1080,1920),{width:360,height:640});assert.deepEqual(remoteResolution(390,844),{width:194,height:422});assert.deepEqual(remoteResolution(844,390),{width:422,height:194});assert.deepEqual(remoteResolution(1024,768),{width:340,height:256});assert.throws(()=>remoteResolution(0,720),RangeError);
});
test('actual video sender keeps its encoding identity and requests frame-rate priority',async()=>{
 let applied;const video={track:{kind:'video'},getParameters:()=>({transactionId:'video',encodings:[{rid:'main',active:true}]}),setParameters:async params=>{applied=params;}};
 const untouched=()=>{throw Error('audio/empty sender must not be modified');};await limitVideoSenders({getSenders:()=>[video,{track:{kind:'audio'},getParameters:untouched},{track:null,getParameters:untouched}]});
 assert.equal(STREAM_FPS,30);assert.equal(VIDEO_BITRATE,4_000_000);assert.equal(applied.transactionId,'video');assert.equal(applied.degradationPreference,'maintain-framerate');assert.deepEqual(applied.encodings,[{rid:'main',active:true,maxBitrate:VIDEO_BITRATE,maxFramerate:STREAM_FPS,priority:'high',networkPriority:'high'}]);
 await assert.rejects(limitVideoSenders({getSenders:()=>[{track:{kind:'video'},getParameters:()=>({encodings:[]})}]}),/not ready/);
});


test('participant DPR chooses a source size that nearly fills its viewport at integer physical scale',async()=>{
 const {canvasPresentation}=await import('../src/lib/services/canvas-resolution.ts');
 for(const [width,height] of [[1366,768],[390,844],[844,390],[1280,720],[1920,1080]])for(const ratio of [1,1.25,1.5,2,3]){
  const bitmap=remoteResolution(width,height,ratio),display=canvasPresentation(width,height,ratio,bitmap);
  assert.ok(bitmap.width*bitmap.height<=640*360);assert.ok(display.width<=width+.01&&display.height<=height+.01);assert.ok(display.width>=width*.98&&display.height>=height*.98,JSON.stringify({width,height,ratio,bitmap,display}));assert.ok(Number.isInteger(display.scale));
 }
 assert.deepEqual(remoteResolution(390,844,3),{width:292,height:632});
 assert.deepEqual(remoteResolution(1366,768,1.25),{width:568,height:320});
});
