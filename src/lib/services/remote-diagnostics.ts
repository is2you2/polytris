/** On-demand, local-only diagnostics; no polling or participant addresses are stored. */
type Stat={id:string;type:string;timestamp:number;[key:string]:unknown};
type Stats=Map<string,Stat>;
const connections=new Map<RTCPeerConnection,string>();
const number=(stat:Stat|undefined,key:string)=>typeof stat?.[key]==='number'?stat[key] as number:undefined;
function delta(before:Stat|undefined,after:Stat,key:string){
 const a=number(before,key),b=number(after,key);
 return a!==undefined&&b!==undefined&&b>=a?b-a:undefined;
}
function average(before:Stat|undefined,after:Stat,total:string,count:string){
 const seconds=delta(before,after,total),n=delta(before,after,count);
 return seconds!==undefined&&n!==undefined&&n>0?Math.round(seconds*1000/n*100)/100:undefined;
}
/** Counter differences, not lifetime averages, reveal a growing media delay. */
export function summarizeRemoteStats(before:Stats,after:Stats){
 const values=[...after.values()],transport=values.find(s=>s.type==='transport'&&s.selectedCandidatePairId);
 const pair=after.get(String(transport?.selectedCandidatePairId))??values.find(s=>s.type==='candidate-pair'&&s.nominated&&s.state==='succeeded');
 const local=after.get(String(pair?.localCandidateId)),remote=after.get(String(pair?.remoteCandidateId));
 return {
  transport:{protocol:local?.protocol,localType:local?.candidateType,remoteType:remote?.candidateType,relayProtocol:local?.relayProtocol,rttMs:number(pair,'currentRoundTripTime')===undefined?undefined:Math.round(number(pair,'currentRoundTripTime')!*1000)},
  video:values.filter(s=>(s.type==='outbound-rtp'||s.type==='inbound-rtp')&&(s.kind??s.mediaType)==='video').map(s=>{
   const old=before.get(s.id),out=s.type==='outbound-rtp',frames=out?'framesEncoded':'framesDecoded',count=delta(old,s,frames),ms=old?s.timestamp-old.timestamp:0;
   return {direction:out?'send':'receive',codec:after.get(String(s.codecId))?.mimeType,width:s.frameWidth,height:s.frameHeight,
    fps:count!==undefined&&ms>0?Math.round(count*1000/ms*10)/10:undefined,
    encodeMs:out?average(old,s,'totalEncodeTime',frames):undefined,
    packetSendDelayMs:out?average(old,s,'totalPacketSendDelay','packetsSent'):undefined,
    decodeMs:out?undefined:average(old,s,'totalDecodeTime',frames),
    receiveProcessingMs:out?undefined:average(old,s,'totalProcessingDelay',frames),
    jitterBufferMs:out?undefined:average(old,s,'jitterBufferDelay','jitterBufferEmittedCount'),
    jitterBufferTargetMs:out?undefined:average(old,s,'jitterBufferTargetDelay','jitterBufferEmittedCount'),
    nackMessages:delta(old,s,'nackCount'),keyframeRequests:delta(old,s,'pliCount'),
    lostPackets:delta(old,s,'packetsLost'),droppedFrames:delta(old,s,'framesDropped'),
    retransmittedPackets:delta(old,s,out?'retransmittedPacketsSent':'retransmittedPacketsReceived'),
    qualityLimitation:s.qualityLimitationReason,implementation:out?s.encoderImplementation:s.decoderImplementation};
  }),
  audio:values.filter(s=>(s.type==='outbound-rtp'||s.type==='inbound-rtp')&&(s.kind??s.mediaType)==='audio').map(s=>{
   const old=before.get(s.id),out=s.type==='outbound-rtp';
   return {direction:out?'send':'receive',codec:after.get(String(s.codecId))?.mimeType,
    packetSendDelayMs:out?average(old,s,'totalPacketSendDelay','packetsSent'):undefined,
    jitterBufferMs:out?undefined:average(old,s,'jitterBufferDelay','jitterBufferEmittedCount'),
    jitterBufferTargetMs:out?undefined:average(old,s,'jitterBufferTargetDelay','jitterBufferEmittedCount'),
    lostPackets:delta(old,s,'packetsLost'),discardedPackets:delta(old,s,'packetsDiscarded'),
    concealedSamples:delta(old,s,'concealedSamples'),
    insertedSamplesForDeceleration:delta(old,s,'insertedSamplesForDeceleration'),
    removedSamplesForAcceleration:delta(old,s,'removedSamplesForAcceleration')};
  })
 };
}
async function read(pc:RTCPeerConnection){const report=await pc.getStats(),stats:Stats=new Map();report.forEach(s=>stats.set(s.id,s as Stat));return stats;}
export async function collectRemoteDiagnostics(durationMs=1000){
 const interval=Math.max(250,Math.min(5000,Number.isFinite(durationMs)?durationMs:1000));
 return Promise.all([...connections].map(async([pc,label])=>{
  try{const before=await read(pc);await new Promise(resolve=>setTimeout(resolve,interval));return {connection:label,state:pc.connectionState,...summarizeRemoteStats(before,await read(pc))};}
  catch{return {connection:label,state:pc.connectionState,error:'Connection closed or statistics unavailable'};}
 }));
}
declare global{interface Window{polytrisRemoteDiagnostics:typeof collectRemoteDiagnostics;}}
export function registerRemoteDiagnostics(pc:RTCPeerConnection,label:string){
 connections.set(pc,label);
 if(typeof window!=='undefined')window.polytrisRemoteDiagnostics=collectRemoteDiagnostics;
 return ()=>{connections.delete(pc);};
}
