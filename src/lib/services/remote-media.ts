export const STREAM_FPS=30;
export const VIDEO_BITRATE=5_000_000;
export const INPUT_CHANNEL_OPTIONS:RTCDataChannelInit={ordered:false,maxRetransmits:0};
/** Original viewport pixels, with a 1080p allocation ceiling for oversized requests. */
export function remoteResolution(width:number,height:number){
 const scale=Math.min(1,Math.sqrt(1920*1080/(width*height)));
 return {width:Math.max(160,Math.floor(width*scale/2)*2),height:Math.max(160,Math.floor(height*scale/2)*2)};
}
/** Prefer the reference project's H.264 path, while retaining interoperable fallbacks. */
export function preferRealtimeCodecs(pc:RTCPeerConnection){
 for(const transceiver of pc.getTransceivers()){
  if(transceiver.sender.track?.kind!=='video'&&transceiver.receiver.track?.kind!=='video')continue;
  const capabilities=transceiver.sender.track?RTCRtpSender.getCapabilities?.('video'):RTCRtpReceiver.getCapabilities?.('video');
  if(!capabilities?.codecs.length)continue;
  const rank=(codec:RTCRtpCodec)=>codec.mimeType.toLowerCase()==='video/h264'?0:codec.mimeType.toLowerCase()==='video/vp8'?1:2;
  try{transceiver.setCodecPreferences([...capabilities.codecs].sort((a,b)=>rank(a)-rank(b)));}catch{/* Keep negotiated browser defaults. */}
 }
}
/** Opus packet duration belongs to the audio media section, not fmtp flags for capture devices. */
export function optimizeRealtimeSdp(sdp:string){
 return sdp.split(/(?=^m=)/m).map(section=>{
  if(!section.startsWith('m=audio '))return section;
  const lines=section.trimEnd().split(/\r?\n/),opus=lines.find(line=>/^a=rtpmap:\d+ opus\/48000/i.test(line))?.match(/^a=rtpmap:(\d+)/)?.[1];
  if(!opus)return section;
  const prefix=`a=fmtp:${opus} `,index=lines.findIndex(line=>line.startsWith(prefix));
  const params=new Map((index<0?'':lines[index].slice(prefix.length)).split(';').map(p=>p.trim()).filter(Boolean).map(p=>{const i=p.indexOf('=');return i<0?[p,'']:[p.slice(0,i),p.slice(i+1)];}));
  for(const [key,value] of Object.entries({minptime:'10',useinbandfec:'1',stereo:'1','sprop-stereo':'1',usedtx:'0'}))params.set(key,value);
  const fmtp=prefix+[...params].map(([key,value])=>value?`${key}=${value}`:key).join(';');if(index<0)lines.push(fmtp);else lines[index]=fmtp;
  return [...lines.filter(line=>!/^a=(?:maxptime|ptime):/.test(line)),'a=ptime:10','a=maxptime:20',''].join('\r\n');
 }).join('');
}
export async function tuneSender(sender:RTCRtpSender,profile=0){
 const params=sender.getParameters();if(!params.encodings?.length)return;
 const video=sender.track?.kind==='video',bitrate=video?[VIDEO_BITRATE,4_000_000,3_000_000][profile]??3_000_000:64000;
 for(const encoding of params.encodings){encoding.priority='high';encoding.networkPriority='high';encoding.maxBitrate=bitrate;if(video){encoding.maxFramerate=STREAM_FPS;encoding.scaleResolutionDownBy=1;}}
 if(video)params.degradationPreference='maintain-framerate';
 try{await sender.setParameters(params);}catch{
  const fallback=sender.getParameters();if(!fallback.encodings?.length)return;
  for(const encoding of fallback.encodings){encoding.maxBitrate=bitrate;if(video)encoding.maxFramerate=STREAM_FPS;}
  try{await sender.setParameters(fallback);}catch{/* Unsupported hints must not break a working connection. */}
 }
}
export function tuneReceiver(receiver:RTCRtpReceiver){
 if(receiver.track?.kind!=='video')return;
 try{if('jitterBufferTarget' in receiver)(receiver as RTCRtpReceiver&{jitterBufferTarget:number}).jitterBufferTarget=0;}catch{/* Older browsers keep their own minimum. */}
 try{if('playoutDelayHint' in receiver)(receiver as RTCRtpReceiver&{playoutDelayHint:number}).playoutDelayHint=0;}catch{/* Legacy Chromium hint. */}
}
export const peerConfig:RTCConfiguration={iceServers:[],iceTransportPolicy:'all',bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'};
