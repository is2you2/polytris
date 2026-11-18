import test from 'node:test';import assert from 'node:assert/strict';
import {summarizeRemoteStats,registerRemoteDiagnostics,collectRemoteDiagnostics} from '../src/lib/services/remote-diagnostics.ts';
const report=entries=>new Map(entries.map(s=>[s.id,s]));
test('diagnostics use interval deltas to separate encode, send, receive and packet recovery delays',()=>{
 const before=report([{id:'out',type:'outbound-rtp',kind:'video',timestamp:1000,framesEncoded:100,totalEncodeTime:2,packetsSent:1000,totalPacketSendDelay:10,nackCount:2,pliCount:1,retransmittedPacketsSent:4},{id:'in',type:'inbound-rtp',kind:'video',timestamp:1000,framesDecoded:100,totalDecodeTime:1,totalProcessingDelay:10,jitterBufferEmittedCount:100,jitterBufferDelay:10,jitterBufferTargetDelay:5,nackCount:2,packetsLost:3,framesDropped:4}]);
 const after=report([{id:'out',type:'outbound-rtp',kind:'video',timestamp:2000,codecId:'codec',framesEncoded:120,totalEncodeTime:2.2,packetsSent:1020,totalPacketSendDelay:10.4,nackCount:5,pliCount:2,retransmittedPacketsSent:10,qualityLimitationReason:'bandwidth'},{id:'in',type:'inbound-rtp',kind:'video',timestamp:2000,framesDecoded:120,totalDecodeTime:1.1,totalProcessingDelay:12,jitterBufferEmittedCount:120,jitterBufferDelay:12,jitterBufferTargetDelay:6,nackCount:5,packetsLost:5,framesDropped:7},{id:'codec',type:'codec',mimeType:'video/VP8'},{id:'transport',type:'transport',selectedCandidatePairId:'pair'},{id:'pair',type:'candidate-pair',localCandidateId:'local',remoteCandidateId:'remote',currentRoundTripTime:.01},{id:'local',type:'local-candidate',protocol:'udp',candidateType:'relay',relayProtocol:'tcp',address:'private-address'},{id:'remote',type:'remote-candidate',candidateType:'host'}]);
 const result=summarizeRemoteStats(before,after),[sender,receiver]=result.video;
 assert.equal(sender.fps,20);assert.equal(sender.encodeMs,10);assert.equal(sender.packetSendDelayMs,20);assert.equal(sender.retransmittedPackets,6);assert.equal(sender.nackMessages,3);
 assert.equal(receiver.decodeMs,5);assert.equal(receiver.receiveProcessingMs,100);assert.equal(receiver.jitterBufferMs,100);assert.equal(receiver.jitterBufferTargetMs,50);assert.equal(receiver.lostPackets,2);assert.equal(receiver.droppedFrames,3);
 assert.deepEqual(result.transport,{protocol:'udp',localType:'relay',remoteType:'host',relayProtocol:'tcp',rttMs:10});assert.ok(!JSON.stringify(result).includes('private-address'));
});
test('missing or reset counters remain unknown rather than reporting zero delay',()=>{
 const before=report([{id:'v',type:'inbound-rtp',kind:'video',timestamp:1000,framesDecoded:100}]);
 const after=report([{id:'v',type:'inbound-rtp',kind:'video',timestamp:2000,framesDecoded:2}]);
 const [video]=summarizeRemoteStats(before,after).video;assert.equal(video.fps,undefined);assert.equal(video.jitterBufferMs,undefined);assert.equal(video.nackMessages,undefined);
});
test('registering diagnostics does not poll; removing the connection releases it',async()=>{
 let calls=0;const pc={getStats(){calls++;throw Error('No automatic polling');}};const stop=registerRemoteDiagnostics(pc,'test');assert.equal(calls,0);stop();assert.deepEqual(await collectRemoteDiagnostics(),[]);assert.equal(calls,0);
});

test('audio diagnostics expose interval buffer delay and time stretching counters separately from video',()=>{
 const before=report([{id:'audio',type:'inbound-rtp',kind:'audio',timestamp:1000,jitterBufferDelay:.5,jitterBufferTargetDelay:.5,jitterBufferEmittedCount:100,concealedSamples:20,insertedSamplesForDeceleration:100,removedSamplesForAcceleration:0}]);
 const after=report([{id:'audio',type:'inbound-rtp',kind:'audio',timestamp:2000,jitterBufferDelay:2.5,jitterBufferTargetDelay:1.5,jitterBufferEmittedCount:120,concealedSamples:30,insertedSamplesForDeceleration:500,removedSamplesForAcceleration:0}]);
 const result=summarizeRemoteStats(before,after);assert.deepEqual(result.video,[]);assert.equal(result.audio.length,1);const [audio]=result.audio;assert.equal(audio.jitterBufferMs,100);assert.equal(audio.jitterBufferTargetMs,50);assert.equal(audio.concealedSamples,10);assert.equal(audio.insertedSamplesForDeceleration,400);assert.equal(audio.removedSamplesForAcceleration,0);
});
