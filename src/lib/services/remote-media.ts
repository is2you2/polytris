export const STREAM_FPS=30;
export const VIDEO_BITRATE=1_000_000; // Actual video sender cap, in bits per second.
export const INPUT_CHANNEL_OPTIONS:RTCDataChannelInit={ordered:false,maxRetransmits:0};
export const REMOTE_STREAM_LIMITS={landscape:{width:640,height:360},portrait:{width:360,height:640}} as const;
/** Fit the participant aspect inside its orientation's budget, without enlarging small viewports. */
export function remoteResolution(width:number,height:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new RangeError('Invalid remote viewport');
 const limit=height>width?REMOTE_STREAM_LIMITS.portrait:REMOTE_STREAM_LIMITS.landscape;
 const scale=Math.min(1,limit.width/width,limit.height/height);
 return {width:Math.max(2,Math.floor(width*scale/2)*2),height:Math.max(2,Math.floor(height*scale/2)*2)};
}
/** Match works/webrtc.ts literally, including addTrack followed by separate empty transceivers. */
export function configureReferenceHost(pc:RTCPeerConnection,stream:MediaStream){
 stream.getTracks().forEach(track=>pc.addTrack(track,stream));
 const input=pc.createDataChannel('input',INPUT_CHANNEL_OPTIONS);
 const video=pc.addTransceiver('video',{direction:'sendonly'}),audio=pc.addTransceiver('audio',{direction:'sendonly'});
 const videoParams=video.sender.getParameters();
 videoParams.encodings=[{maxBitrate:5000,maxFramerate:30,networkPriority:'high'}];
 videoParams.degradationPreference='maintain-framerate';
 // Preserve the reference's settings and timing. Report rejection without substituting other settings.
 void video.sender.setParameters(videoParams).catch(error=>console.warn('Reference video parameters rejected',error));
 const audioParams=audio.sender.getParameters();
 audioParams.encodings=[{maxBitrate:64000,networkPriority:'high'}];
 void audio.sender.setParameters(audioParams).catch(error=>console.warn('Reference audio parameters rejected',error));
 return input;
}
/** Experimental limit on the senders that actually carry video, preserving encoding identities. */
export async function limitVideoSenders(pc:RTCPeerConnection){
 await Promise.all(pc.getSenders().filter(sender=>sender.track?.kind==='video').map(async sender=>{
  const params=sender.getParameters();
  if(!params.encodings?.length)throw new Error('Video encoding parameters are not ready');
  for(const encoding of params.encodings){encoding.maxBitrate=VIDEO_BITRATE;encoding.maxFramerate=STREAM_FPS;}
  await sender.setParameters(params);
 }));
}
export function configureReferenceReceiver(pc:RTCPeerConnection){
 const video=pc.addTransceiver('video',{direction:'recvonly'}),receiver=video.receiver;
 (receiver as RTCRtpReceiver&{jitterBufferTarget:number}).jitterBufferTarget=0;
 if('playoutDelayHint' in receiver)(receiver as RTCRtpReceiver&{playoutDelayHint:number}).playoutDelayHint=0;
 pc.addTransceiver('audio',{direction:'recvonly'});
}
/** The SDP transformation is copied from works/webrtc.ts without value normalization. */
export function optimizeRealtimeSdp(sdp:string):string{
let lines = sdp.split('\r\n');
// 1. [추가] H.264 코덱 우선순위 강제 조정 (VP8/VP9/AV1 인코딩 부하 절감)
let mVideoIdx = -1;
for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('m=video ')) {
        mVideoIdx = i;
        break;
    }
}
if (mVideoIdx !== -1) {
    const mLine = lines[mVideoIdx];
    // 예시: m=video 9 UDP/TLS/RTP/SAVPF 96 97 98 102 127 ...
    const parts = mLine.split(' ');
    const header = parts.slice(0, 3); // ["m=video", "9", "UDP/TLS/RTP/SAVPF"]
    const payloads = parts.slice(3);   // ["96", "97", "98", ...]

    // H264 페이로드 번호 찾기
    const h264Payloads: string[] = [];
    const otherPayloads: string[] = [];

    payloads.forEach(pt => {
        // 해당 pt(Payload Type)를 사용하는 rtpmap 라인 조회
        const rtpmapLine = lines.find(l => l.startsWith(`a=rtpmap:${pt} `));
        if (rtpmapLine && rtpmapLine.toLowerCase().includes('h264')) {
            h264Payloads.push(pt);
        } else {
            otherPayloads.push(pt);
        }
    });

    // H264 페이로드를 맨 앞으로 배치하여 우선순위 1위로 강제 고정
    if (h264Payloads.length > 0) {
        const newMLine = [...header, ...h264Payloads, ...otherPayloads].join(' ');
        lines[mVideoIdx] = newMLine;
    }
}

// 2. Opus 오디오 설정 최적화 (기존 유지)
let opusPayload: string | null = null;
for (const line of lines) {
    const match = line.match(/^a=rtpmap:(\d+)\s+opus\/48000/i);
    if (match) {
        opusPayload = match[1];
        break;
    }
}

if (opusPayload) {
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].startsWith(`a=fmtp:${opusPayload}`)) {
            const additions = [
                'minptime=10',
                'maxptime=20',
                'ptime=20',
                'useinbandfec=1',
                'stereo=1',
                'sprop-stereo=1',
                'echoCancellation=0',
                'noiseSuppression=0'
            ];
            for (const option of additions) {
                if (!lines[i].includes(option)) {
                    lines[i] += `;${option}`;
                }
            }
        }
    }
}

// 3. H264 비트레이트 힌트 (기존 유지)
for (let i = 0; i < lines.length; i++) {
    if (
        lines[i].startsWith('a=fmtp:') &&
        lines[i].includes('profile-level-id=')
    ) {
        if (!lines[i].includes('x-google-min-bitrate')) {
            lines[i] += ';x-google-min-bitrate=2000';
        }
        if (!lines[i].includes('x-google-max-bitrate')) {
            lines[i] += ';x-google-max-bitrate=5000';
        }
    }
}
return lines.join('\r\n');
}
export const peerConfig:RTCConfiguration={iceServers:undefined,iceTransportPolicy:'all',bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'};
