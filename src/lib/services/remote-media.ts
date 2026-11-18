import { CAPTURE_FPS } from './canvas-resolution.ts';
export const STREAM_FPS=CAPTURE_FPS;
export const VIDEO_BITRATE=4_000_000; // Actual video sender cap, in bits per second.
export const INPUT_CHANNEL_OPTIONS:RTCDataChannelInit={ordered:false,maxRetransmits:0};
export const REMOTE_STREAM_LIMITS={landscape:{width:640,height:360},portrait:{width:360,height:640}} as const;
/** Fit the participant aspect inside its orientation's budget, without enlarging small viewports. */
export function remoteResolution(width:number,height:number,pixelRatio=1){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new RangeError('Invalid remote viewport');
 const ratio=Number.isFinite(pixelRatio)&&pixelRatio>=.25&&pixelRatio<=8?pixelRatio:1;
 const limit=height>width?REMOTE_STREAM_LIMITS.portrait:REMOTE_STREAM_LIMITS.landscape;
 const physicalWidth=Math.floor(width*ratio),physicalHeight=Math.floor(height*ratio);
 const scale=Math.max(1,Math.ceil(ratio),Math.ceil(Math.max(physicalWidth/limit.width,physicalHeight/limit.height)));
 return {width:Math.max(2,Math.floor(physicalWidth/scale/2)*2),height:Math.max(2,Math.floor(physicalHeight/scale/2)*2)};
}
/** Attach only real media tracks; no idle RTP sections or SDP bitrate overrides. */
export function configureRealtimeHost(pc:RTCPeerConnection,stream:MediaStream){
 for(const track of stream.getTracks()){
  if(track.kind==='video')track.contentHint='motion';
  pc.addTransceiver(track,{direction:'sendonly',streams:[stream]});
 }
 return pc.createDataChannel('input',INPUT_CHANNEL_OPTIONS);
}
/** Configure the actual negotiated sender, retaining its encoding identity. */
export async function limitVideoSenders(pc:RTCPeerConnection){
 await Promise.all(pc.getSenders().filter(sender=>sender.track?.kind==='video').map(async sender=>{
  const params=sender.getParameters();
  if(!params.encodings?.length)throw new Error('Video encoding parameters are not ready');
  params.degradationPreference='maintain-framerate';
  for(const encoding of params.encodings){encoding.maxBitrate=VIDEO_BITRATE;encoding.maxFramerate=STREAM_FPS;encoding.priority='high';encoding.networkPriority='high';}
  await sender.setParameters(params);
 }));
}
export function minimizeReceiverDelay(receiver:RTCRtpReceiver){
 // Video-only hints. Audio retains the browser's default playout policy.
 try{if('jitterBufferTarget' in receiver)receiver.jitterBufferTarget=0;}catch{}
 try{if('playoutDelayHint' in receiver)(receiver as RTCRtpReceiver&{playoutDelayHint:number}).playoutDelayHint=0;}catch{}
}
export function configureRealtimeReceiver(pc:RTCPeerConnection){
 for(const kind of ['video','audio']){const receiver=pc.addTransceiver(kind,{direction:'recvonly'}).receiver;if(kind==='video')minimizeReceiverDelay(receiver);}
}
export const peerConfig:RTCConfiguration={iceServers:undefined,iceTransportPolicy:'all',bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'};
