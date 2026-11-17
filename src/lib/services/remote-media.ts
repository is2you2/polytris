export const STREAM_FPS=60;
export const VIDEO_BITRATE=1_500_000;
export function remoteResolution(width:number,height:number){
 const limit=height>width?{width:360,height:640}:{width:640,height:360},scale=Math.min(1,limit.width/width,limit.height/height);
 return {width:Math.max(160,Math.floor(width*scale/2)*2),height:Math.max(160,Math.floor(height*scale/2)*2)};
}
export function preferRealtimeCodecs(pc:RTCPeerConnection){
 const codecs=RTCRtpReceiver.getCapabilities?.('video')?.codecs;if(!codecs)return;
 for(const transceiver of pc.getTransceivers())if(transceiver.sender.track?.kind==='video')try{transceiver.setCodecPreferences([...codecs].sort((a,b)=>Number(b.mimeType.toLowerCase()==='video/vp8')-Number(a.mimeType.toLowerCase()==='video/vp8')));}catch{/* Keep negotiated browser defaults. */}
}
export async function tuneSender(sender:RTCRtpSender,profile=0){
 const params=sender.getParameters();if(!params.encodings?.length)return;
 for(const encoding of params.encodings){encoding.priority='high';encoding.networkPriority='high';encoding.maxBitrate=sender.track?.kind==='audio'?64000:[VIDEO_BITRATE,950000,600000][profile]??600000;if(sender.track?.kind==='video'){encoding.maxFramerate=[60,40,30][profile]??30;encoding.scaleResolutionDownBy=profile>=2?1.5:1;}}
 if(sender.track?.kind==='video')params.degradationPreference='maintain-framerate';
 try{await sender.setParameters(params);}catch{
  const fallback=sender.getParameters();if(!fallback.encodings?.length)return;
  for(const encoding of fallback.encodings){encoding.maxBitrate=sender.track?.kind==='audio'?64000:[VIDEO_BITRATE,950000,600000][profile]??600000;if(sender.track?.kind==='video')encoding.maxFramerate=[60,40,30][profile]??30;}
  try{await sender.setParameters(fallback);}catch{/* Unsupported hints must not break a working connection. */}
 }
}
export function tuneReceiver(receiver:RTCRtpReceiver){
 try{if('jitterBufferTarget' in receiver)(receiver as RTCRtpReceiver&{jitterBufferTarget:number}).jitterBufferTarget=0;}catch{/* Older browsers keep their own minimum. */}
 try{if('playoutDelayHint' in receiver)(receiver as RTCRtpReceiver&{playoutDelayHint:number}).playoutDelayHint=0;}catch{/* Legacy Chromium hint. */}
}
export const peerConfig:RTCConfiguration={iceServers:[],bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'};
