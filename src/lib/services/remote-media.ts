export const STREAM_FPS=60;
export const VIDEO_BITRATE=8_000_000;
/** Original viewport pixels, with a 1080p allocation ceiling for oversized requests. */
export function remoteResolution(width:number,height:number){
 const scale=Math.min(1,Math.sqrt(1920*1080/(width*height)));
 return {width:Math.max(160,Math.floor(width*scale/2)*2),height:Math.max(160,Math.floor(height*scale/2)*2)};
}
export function preferRealtimeCodecs(pc:RTCPeerConnection){
 const codecs=RTCRtpReceiver.getCapabilities?.('video')?.codecs;if(!codecs)return;
 for(const transceiver of pc.getTransceivers())if(transceiver.sender.track?.kind==='video')try{transceiver.setCodecPreferences([...codecs].sort((a,b)=>Number(b.mimeType.toLowerCase()==='video/vp8')-Number(a.mimeType.toLowerCase()==='video/vp8')));}catch{/* Keep negotiated browser defaults. */}
}
export async function tuneSender(sender:RTCRtpSender,profile=0){
 const params=sender.getParameters();if(!params.encodings?.length)return;
 for(const encoding of params.encodings){encoding.priority='high';encoding.networkPriority='high';encoding.maxBitrate=sender.track?.kind==='audio'?64000:[VIDEO_BITRATE,6_000_000,4_000_000][profile]??4_000_000;if(sender.track?.kind==='video'){encoding.maxFramerate=[60,45,30][profile]??30;encoding.scaleResolutionDownBy=1;}}
 if(sender.track?.kind==='video')params.degradationPreference='maintain-resolution';
 try{await sender.setParameters(params);}catch{
  const fallback=sender.getParameters();if(!fallback.encodings?.length)return;
  for(const encoding of fallback.encodings){encoding.maxBitrate=sender.track?.kind==='audio'?64000:[VIDEO_BITRATE,6_000_000,4_000_000][profile]??4_000_000;if(sender.track?.kind==='video')encoding.maxFramerate=[60,45,30][profile]??30;}
  try{await sender.setParameters(fallback);}catch{/* Unsupported hints must not break a working connection. */}
 }
}
export function tuneReceiver(receiver:RTCRtpReceiver){
 try{if('jitterBufferTarget' in receiver)(receiver as RTCRtpReceiver&{jitterBufferTarget:number}).jitterBufferTarget=0;}catch{/* Older browsers keep their own minimum. */}
 try{if('playoutDelayHint' in receiver)(receiver as RTCRtpReceiver&{playoutDelayHint:number}).playoutDelayHint=0;}catch{/* Legacy Chromium hint. */}
}
export const peerConfig:RTCConfiguration={iceServers:[],bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'};
