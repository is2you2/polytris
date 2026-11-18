import test from 'node:test';import assert from 'node:assert/strict';
import {STREAM_FPS,VIDEO_BITRATE,INPUT_CHANNEL_OPTIONS,preferRealtimeCodecs,optimizeRealtimeSdp,tuneSender,tuneReceiver} from '../src/lib/services/remote-media.ts';
test('reference realtime policy uses unretransmitted input, 30fps and five Mbps on the real sender',async()=>{
 assert.deepEqual(INPUT_CHANNEL_OPTIONS,{ordered:false,maxRetransmits:0});assert.equal(STREAM_FPS,30);assert.equal(VIDEO_BITRATE,5_000_000);
 let applied;const sender={track:{kind:'video'},getParameters:()=>({encodings:[{rid:'main'}]}),async setParameters(p){applied=p;}};await tuneSender(sender);assert.equal(applied.encodings[0].rid,'main');assert.equal(applied.encodings[0].maxBitrate,5_000_000);assert.equal(applied.encodings[0].maxFramerate,30);assert.equal(applied.encodings[0].scaleResolutionDownBy,1);assert.equal(applied.degradationPreference,'maintain-framerate');
 await tuneSender(sender,2);assert.equal(applied.encodings[0].maxFramerate,30);assert.equal(applied.encodings[0].maxBitrate,3_000_000);
});
test('video latency hints do not force zero audio jitter; unsupported sender hints retain a bitrate fallback',async()=>{
 const audio={track:{kind:'audio'},jitterBufferTarget:77,playoutDelayHint:.02},video={track:{kind:'video'},jitterBufferTarget:77,playoutDelayHint:.02};tuneReceiver(audio);tuneReceiver(video);assert.equal(audio.jitterBufferTarget,77);assert.equal(audio.playoutDelayHint,.02);assert.equal(video.jitterBufferTarget,0);assert.equal(video.playoutDelayHint,0);
 let calls=0,applied;await tuneSender({track:{kind:'audio'},getParameters:()=>({encodings:[{}]}),async setParameters(p){if(++calls===1)throw Error('Hints unsupported');applied=p;}});assert.equal(calls,2);assert.equal(applied.encodings[0].maxBitrate,64000);assert.equal(applied.encodings[0].maxFramerate,undefined);
});
test('H264 preferences apply to both send and receive transceivers and retain fallbacks',()=>{
 const codecs=['video/VP9','video/rtx','video/VP8','video/H264'].map(mimeType=>({mimeType,clockRate:90000}));
 const oldSender=globalThis.RTCRtpSender,oldReceiver=globalThis.RTCRtpReceiver;
 try{globalThis.RTCRtpSender={getCapabilities:()=>({codecs})};globalThis.RTCRtpReceiver={getCapabilities:()=>({codecs})};
  const preferences=[];preferRealtimeCodecs({getTransceivers:()=>[{sender:{track:{kind:'video'}},receiver:{track:{kind:'video'}},setCodecPreferences:list=>preferences.push(list)},{sender:{track:null},receiver:{track:{kind:'video'}},setCodecPreferences:list=>preferences.push(list)}]});
  assert.equal(preferences.length,2);for(const list of preferences){assert.equal(list[0].mimeType,'video/H264');assert.equal(list[1].mimeType,'video/VP8');assert.equal(list.length,codecs.length);}
 }finally{if(oldSender===undefined)delete globalThis.RTCRtpSender;else globalThis.RTCRtpSender=oldSender;if(oldReceiver===undefined)delete globalThis.RTCRtpReceiver;else globalThis.RTCRtpReceiver=oldReceiver;}
});
test('Opus SDP tuning is scoped, idempotent and uses packet duration attributes without duplicate fmtp keys',()=>{
 const original=['v=0','m=audio 9 UDP/TLS/RTP/SAVPF 111','a=rtpmap:111 opus/48000/2','a=fmtp:111 minptime=20;useinbandfec=0;stereo=0','a=ptime:60','m=video 9 UDP/TLS/RTP/SAVPF 96','a=rtpmap:96 H264/90000','a=fmtp:96 profile-level-id=42e01f',''].join('\r\n');const sdp=optimizeRealtimeSdp(original);assert.equal(optimizeRealtimeSdp(sdp),sdp);assert.ok(sdp.includes('minptime=10;useinbandfec=1;stereo=1'));assert.ok(sdp.includes('a=ptime:10\r\na=maxptime:20\r\nm=video'));assert.equal(sdp.split('m=video')[1],original.split('m=video')[1]);assert.equal((sdp.match(/minptime=/g)||[]).length,1);assert.ok(!sdp.includes('echoCancellation'));
});
