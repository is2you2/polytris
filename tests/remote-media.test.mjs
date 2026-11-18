import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {stripTypeScriptTypes} from 'node:module';
import {configureReferenceHost,configureReferenceReceiver,optimizeRealtimeSdp,peerConfig,remoteResolution} from '../src/lib/services/remote-media.ts';
const original=await readFile(new URL('../works/webrtc.ts',import.meta.url),'utf8');
const {WebRTCService}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(original.replace('export class WebRTCService','class WebRTCService').replace('class WebRTCService','export class WebRTCService'))).toString('base64'));
function fixture(){const trace=[];class PC{
 constructor(config){trace.push(['config',config]);}
 addTrack(track,stream){trace.push(['track',track.kind,stream.id]);}
 createDataChannel(name,options){trace.push(['channel',name,options]);return {};}
 addTransceiver(kind,options){trace.push(['transceiver',kind,options]);const receiver={track:{kind}};for(const key of ['jitterBufferTarget','playoutDelayHint'])Object.defineProperty(receiver,key,{get:()=>99,set:value=>trace.push(['receiver',kind,key,value])});return {receiver,sender:{getParameters:()=>({encodings:[]}),setParameters:params=>{trace.push(['parameters',kind,structuredClone(params)]);return Promise.resolve();}}};}
 }return {PC,trace};}
const stream={id:'game-stream',getTracks:()=>[{kind:'video'},{kind:'audio'}]};
test('host track/transceiver/channel settings and call order equal works/webrtc.ts, including 5000 bps on the empty sender',()=>{
 const a=fixture(),b=fixture(),oldPC=globalThis.RTCPeerConnection,oldStream=globalThis.MediaStream;
 try{globalThis.RTCPeerConnection=a.PC;globalThis.MediaStream=class{};new WebRTCService({isHost:true,ws:{send(){}},mediaStream:stream}).createConnection('P2');
  configureReferenceHost(new b.PC(peerConfig),stream);assert.deepEqual(b.trace,a.trace);
 }finally{if(oldPC===undefined)delete globalThis.RTCPeerConnection;else globalThis.RTCPeerConnection=oldPC;if(oldStream===undefined)delete globalThis.MediaStream;else globalThis.MediaStream=oldStream;}
});
test('receiver transceiver creation and video-only zero jitter equal the reference',()=>{
 const a=fixture(),b=fixture(),oldPC=globalThis.RTCPeerConnection,oldStream=globalThis.MediaStream;
 try{globalThis.RTCPeerConnection=a.PC;globalThis.MediaStream=class{};const service=new WebRTCService({isHost:false,ws:{send(){}}});service.createConnection('host');configureReferenceReceiver(new b.PC(peerConfig));assert.deepEqual(b.trace,a.trace);
 }finally{if(oldPC===undefined)delete globalThis.RTCPeerConnection;else globalThis.RTCPeerConnection=oldPC;if(oldStream===undefined)delete globalThis.MediaStream;else globalThis.MediaStream=oldStream;}
});
test('offer/answer SDP output equals the original implementation without normalization',()=>{
 const reference=new WebRTCService({isHost:false,ws:{send(){}}});
 for(const sdp of [
 ['v=0','m=video 9 UDP/TLS/RTP/SAVPF 96 97 102 103','a=rtpmap:96 VP8/90000','a=rtpmap:97 rtx/90000','a=rtpmap:102 H264/90000','a=rtpmap:103 rtx/90000','a=fmtp:102 profile-level-id=42e01f;packetization-mode=1','m=audio 9 UDP/TLS/RTP/SAVPF 111','a=rtpmap:111 opus/48000/2','a=fmtp:111 minptime=20;stereo=0',''].join('\r\n'),
 ['v=0','m=audio 9 UDP/TLS/RTP/SAVPF 111','a=rtpmap:111 opus/48000/2','m=video 9 UDP/TLS/RTP/SAVPF 96','a=rtpmap:96 VP8/90000',''].join('\r\n')]){assert.equal(optimizeRealtimeSdp(sdp),reference.optimizeSDPLatency(sdp));assert.equal(optimizeRealtimeSdp(optimizeRealtimeSdp(sdp)),reference.optimizeSDPLatency(reference.optimizeSDPLatency(sdp)));}
});
test('remote raster restores the previous 640x360 and 360x640 bounds',()=>{
 for(const [w,h] of [[1920,1080],[3840,2160],[1280,720]])assert.deepEqual(remoteResolution(w,h),{width:640,height:360});
 assert.deepEqual(remoteResolution(1080,1920),{width:360,height:640});assert.deepEqual(remoteResolution(390,844),{width:294,height:640});assert.deepEqual(remoteResolution(844,390),{width:640,height:294});assert.deepEqual(remoteResolution(1024,768),{width:480,height:360});assert.throws(()=>remoteResolution(0,720),RangeError);
});

test('video processor options and RAF output match the reference default-buffer path',async()=>{
 const {createRemoteDisplay}=await import('../src/lib/services/remote-display.ts');
 const saved={processor:globalThis.MediaStreamTrackProcessor,raf:globalThis.requestAnimationFrame,cancel:globalThis.cancelAnimationFrame};
 const options=[],readers=[],callbacks=[],draws=[];const track={kind:'video'};
 globalThis.MediaStreamTrackProcessor=class{constructor(config){options.push(config);const pending=[];let stopped=false;this.readable={getReader:()=>({read:()=>stopped?Promise.resolve({done:true}):new Promise(resolve=>pending.push(resolve)),cancel:()=>{stopped=true;pending.splice(0).forEach(resolve=>resolve({done:true}));return Promise.resolve();},releaseLock(){}})};readers.push({push:value=>pending.shift()({done:false,value})});}};
 globalThis.requestAnimationFrame=callback=>{callbacks.push(callback);return callbacks.length;};globalThis.cancelAnimationFrame=()=>{};
 const makeCanvas=()=>({width:640,height:360,dataset:{},getContext:()=>({drawImage:(...args)=>draws.push(args)})});
 let display,conn;
 try{const reference=new WebRTCService({isHost:false,ws:{send(){}},canvasElement:makeCanvas()});conn={};await reference.processVideoTrack(track,conn);display=createRemoteDisplay(makeCanvas(),()=>{},()=>{});display.attach(track);assert.deepEqual(options,[{track},{track}]);
  const frames=Array.from({length:4},(_,i)=>({timestamp:4-i,displayWidth:640,displayHeight:360,closed:0,close(){this.closed++;}}));readers[0].push(frames[0]);readers[1].push(frames[2]);await Promise.resolve();readers[0].push(frames[1]);readers[1].push(frames[3]);await Promise.resolve();const first=callbacks.splice(0);first.forEach(callback=>callback());assert.equal(draws.length,2);assert.deepEqual(draws[0].slice(1),draws[1].slice(1));assert.equal(draws[0][0],frames[1]);assert.equal(draws[1][0],frames[3]);assert.ok(frames.every(frame=>frame.closed===1));
 }finally{display?.dispose();await conn?.processorReader?.cancel();globalThis.requestAnimationFrame=saved.raf;globalThis.cancelAnimationFrame=saved.cancel;if(saved.processor===undefined)delete globalThis.MediaStreamTrackProcessor;else globalThis.MediaStreamTrackProcessor=saved.processor;}
});

test('experimental limit applies to actual video encodings, preserving identity and other settings',async()=>{
 const {limitVideoSenders,VIDEO_BITRATE,STREAM_FPS}=await import('../src/lib/services/remote-media.ts');
 let applied;const video={track:{kind:'video'},getParameters:()=>({transactionId:'video-transaction',degradationPreference:'balanced',encodings:[{rid:'main',active:true,scaleResolutionDownBy:1}]}),setParameters:async params=>{applied=params;}};
 const untouched=()=>{throw Error('audio/empty sender must not be modified');};await limitVideoSenders({getSenders:()=>[video,{track:{kind:'audio'},getParameters:untouched},{track:null,getParameters:untouched}]});
 assert.equal(VIDEO_BITRATE,1_000_000);assert.equal(applied.transactionId,'video-transaction');assert.equal(applied.degradationPreference,'balanced');assert.deepEqual(applied.encodings,[{rid:'main',active:true,scaleResolutionDownBy:1,maxBitrate:VIDEO_BITRATE,maxFramerate:STREAM_FPS}]);
 await assert.rejects(limitVideoSenders({getSenders:()=>[{track:{kind:'video'},getParameters:()=>({encodings:[]})}]}),/not ready/);
});
