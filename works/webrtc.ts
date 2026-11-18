// src/lib/services/webrtc.ts

interface Connection {
    pc: RTCPeerConnection;
    dataChannel?: RTCDataChannel;
    remoteStream?: MediaStream;
    pendingCandidates: RTCIceCandidateInit[];
    processorReader?: ReadableStreamDefaultReader<VideoFrame>; // 스트림 해제를 위해 저장
}

interface WebRTCOptions {
    isHost: boolean;
    ws: WebSocket;
    mediaStream?: MediaStream;
    // videoElement 대신 canvasElement 또는 프레임 콜백 함수를 받습니다.
    canvasElement?: HTMLCanvasElement;
    onVideoFrame?: (frame: VideoFrame) => void;
    iceServers?: RTCIceServer[];
    onInput?: (data: any, fromUuid: string) => void;
    onDisconnect?: (targetUuid: string) => void;
}

export class WebRTCService {
    connections: Map<string, Connection> = new Map();
    isHost: boolean;
    ws: WebSocket;
    mediaStream?: MediaStream;
    canvasElement?: HTMLCanvasElement;
    onVideoFrame?: (frame: VideoFrame) => void;
    iceServers?: RTCIceServer[];
    onInput?: (data: any, fromUuid: string) => void;
    onDisconnect?: (targetUuid: string) => void;

    constructor(options: WebRTCOptions) {
        this.isHost = options.isHost;
        this.ws = options.ws;
        this.mediaStream = options.mediaStream;
        this.canvasElement = options.canvasElement;
        this.onVideoFrame = options.onVideoFrame;
        this.iceServers = options.iceServers;
        this.onInput = options.onInput;
        this.onDisconnect = options.onDisconnect;
    }

    private createConnection(targetUuid: string) {
        console.log(`PeerConnection 생성: to ${targetUuid}, isHost: ${this.isHost}`);
        const pc = new RTCPeerConnection({
            iceServers: this.iceServers,
            iceTransportPolicy: 'all',
            bundlePolicy: 'max-bundle',
            rtcpMuxPolicy: 'require',
        });

        const conn: Connection = {
            pc,
            pendingCandidates: [],
            remoteStream: new MediaStream()
        };
        this.connections.set(targetUuid, conn);

        if (this.isHost && this.mediaStream) {
            console.log(`호스트 트랙 추가: ${this.mediaStream.getTracks().length}개 트랙`);
            this.mediaStream.getTracks().forEach(track => {
                pc.addTrack(track, this.mediaStream!);
            });
        }

        pc.onicecandidate = (ev) => {
            if (ev.candidate) {
                this.ws.send(JSON.stringify({
                    type: 'msg',
                    to: targetUuid,
                    data: {
                        type: 'ice-candidate',
                        candidate: ev.candidate
                    }
                }));
            }
        };

        pc.onconnectionstatechange = () => {
            console.log(`연결 상태 변경 (${targetUuid}): ${pc.connectionState}`);
            if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
                this.closeConnection(targetUuid);
                if (this.onDisconnect) this.onDisconnect(targetUuid);
            }
        };

        pc.ontrack = async (ev) => {
            console.log('트랙 수신됨:', ev.track.kind);
            if (this.isHost) return;
            // 1. 비디오 트랙 처리 (기존대로 TrackProcessor 동작)
            if (ev.track.kind === 'video') {
                this.processVideoTrack(ev.track, conn);
            }
            // 2. 오디오 트랙 처리 (소리 안 나는 문제 해결 핵심!)
            else if (ev.track.kind === 'audio') {
                console.log('오디오 트랙 재생 파이프라인 생성');
                // 화면에 보이지 않는 HTML5 Audio 엘리먼트 생성
                const audioEl = document.createElement('audio');
                // 중요: 오디오 트랙 전용 MediaStream을 새로 만들어 할당합니다.
                audioEl.srcObject = new MediaStream([ev.track]);
                // 오디오 재생 시도
                audioEl.play().catch(e => {
                    console.warn("오디오 자동 재생이 브라우저에 의해 차단됨 (사용자 상호작용 필요):", e);
                    // 만약 차단되었다면 사용자가 화면을 클릭(또는 키 입력)할 때 재생되도록 이벤트를 겁니다.
                    const resumeAudio = () => {
                        audioEl.play()
                            .then(() => {
                                console.log("오디오 재생 성공 (사용자 제스처 감지)");
                                window.removeEventListener('click', resumeAudio);
                                window.removeEventListener('keydown', resumeAudio);
                            })
                            .catch(err => console.error("오디오 재개 실패:", err));
                    };
                    window.addEventListener('click', resumeAudio);
                    window.addEventListener('keydown', resumeAudio);
                });
            }
        };

        if (this.isHost) {
            const dc = pc.createDataChannel('input', {
                ordered: false,
                maxRetransmits: 0,
            });
            this.setupDataChannel(dc, targetUuid);
            conn.dataChannel = dc;

            const transceiverVideo = pc.addTransceiver("video", { direction: "sendonly" });
            const transceiverAudio = pc.addTransceiver("audio", { direction: "sendonly" });

            // 호스트 측 인코딩 제한 설정 (지연 최소화 설정)
            {
                const sender = transceiverVideo.sender;
                const params = sender.getParameters();
                params.encodings = [{
                    maxBitrate: 5000,
                    maxFramerate: 30,
                    networkPriority: "high"
                }];
                params.degradationPreference = 'maintain-framerate'; // 프레임율 유지 우선
                sender.setParameters(params);
            }
            {
                const audioSender = transceiverAudio.sender;
                const params = audioSender.getParameters();
                params.encodings = [{
                    maxBitrate: 64000,
                    networkPriority: 'high',
                }];
                audioSender.setParameters(params);
            }
        } else {
            pc.ondatachannel = (ev) => {
                const dc = ev.channel;
                this.setupDataChannel(dc, targetUuid);
                conn.dataChannel = dc;
            };

            const transceiverVideo = pc.addTransceiver("video", { direction: "recvonly" });
            const videoReceiver = transceiverVideo.receiver;
            videoReceiver.jitterBufferTarget = 0;
            if ('playoutDelayHint' in videoReceiver) {
                videoReceiver.playoutDelayHint = 0;
            }
            // [수정] 오디오 수신 설정 - 과도한 지연 제어 제거 (지직거림 방지 핵심)
            pc.addTransceiver("audio", { direction: "recvonly" });
        }
        return pc;
    }

    async processVideoTrack(track: MediaStreamTrack, conn: Connection) {
        try {
            const ctx = this.canvasElement?.getContext('2d');
            if (!ctx || !this.canvasElement) return;

            // --- 1. MediaStreamTrackProcessor를 지원하는 브라우저 (Chrome, Edge 등) ---
            // @ts-ignore
            if (typeof MediaStreamTrackProcessor !== 'undefined') {
                // @ts-ignore
                const processor = new MediaStreamTrackProcessor({ track });
                const reader = processor.readable.getReader();
                conn.processorReader = reader;

                let latestFrame: VideoFrame | null = null;

                // 프레임을 읽어오는 루프
                const readLoop = async () => {
                    while (true) {
                        const { done, value: frame } = await reader.read();
                        if (done) break;

                        if (frame) {
                            if (latestFrame) {
                                latestFrame.close(); // 이전 프레임 폐기 (스킵)
                            }
                            latestFrame = frame;
                        }
                    }
                };
                readLoop();

                // 화면 주기에 맞춰 그리는 루프
                const renderLoop = () => {
                    if (!conn.processorReader) return;

                    if (latestFrame) {
                        ctx.drawImage(latestFrame, 0, 0, this.canvasElement!.width, this.canvasElement!.height);
                        latestFrame.close();
                        latestFrame = null;
                    }
                    requestAnimationFrame(renderLoop);
                };
                requestAnimationFrame(renderLoop);

                // --- 2. 미지원 브라우저 폴백 처리 (Safari, Firefox 등) ---
            } else {
                console.log("MediaStreamTrackProcessor 미지원 브라우저: Video Element 폴백을 사용합니다.");

                // 가상의 비디오 엘리먼트 생성 및 설정
                const video = document.createElement('video');
                video.srcObject = new MediaStream([track]);
                video.muted = true;
                video.playsInline = true;

                // 연결 종료 시 참조를 끊기 위해 conn 객체에 기록 (종료 로직에서 video.pause() 처리용)
                // @ts-ignore
                conn.fallbackVideo = video;

                // video.onloadedmetadata 대신 온전하게 재생이 시작된 시점을 잡습니다.
                video.onplaying = () => {
                    console.log(`비디오 스트림 재생 시작 해상도: ${video.videoWidth}x${video.videoHeight}`);
                    requestAnimationFrame(renderLoopFallback);
                };

                // 비디오 메타데이터가 로드되면 재생 시작
                video.onloadedmetadata = async () => {
                    try {
                        await video.play();
                    } catch (e) {
                        console.error("폴백 비디오 재생 실패:", e);
                    }
                };

                // 브라우저 화면 주기에 맞춰 비디오 화면을 캔버스에 드로잉
                const renderLoopFallback = () => {
                    // 외부에서 연결을 끊었을 때 루프 탈출 조건 (구현 환경에 맞게 conn 변수 체크)
                    if (conn.processorReader === null || video.paused) return;

                    if (video.readyState >= video.HAVE_CURRENT_DATA) {
                        ctx.drawImage(video, 0, 0, this.canvasElement!.width, this.canvasElement!.height);
                    }
                    requestAnimationFrame(renderLoopFallback);
                };
                requestAnimationFrame(renderLoopFallback);
            }

        } catch (error) {
            console.error("TrackProcessor 실행 중 에러:", error);
        }
    }

    private setupDataChannel(dc: RTCDataChannel, targetUuid: string) {
        dc.onmessage = (ev) => {
            if (this.onInput) {
                try {
                    const data = JSON.parse(ev.data);
                    this.onInput(data, targetUuid);
                } catch (e) {
                    console.error("DataChannel 메시지 오류:", e);
                }
            }
        };
        dc.onopen = () => console.log(`DataChannel 연결됨: ${targetUuid}`);
    }

    private logSDP(type: string, sdp: string) {
        const hasVideo = sdp.includes('m=video');
        const hasAudio = sdp.includes('m=audio');
        console.log(`[SDP ${type}] 비디오: ${hasVideo}, 오디오: ${hasAudio}`);
    }

    async startConnection(targetUuid: string) {
        const pc = this.createConnection(targetUuid);
        const offer = await pc.createOffer();
        offer.sdp = this.optimizeSDPLatency(offer.sdp);
        this.logSDP('Offer', offer.sdp!);
        await pc.setLocalDescription(offer);
        this.ws.send(JSON.stringify({
            type: 'msg',
            to: targetUuid,
            data: {
                type: 'offer',
                sdp: offer
            }
        }));
    }

    async handleOffer(fromUuid: string, sdp: RTCSessionDescriptionInit) {
        const pc = this.createConnection(fromUuid);
        this.logSDP('Remote Offer', sdp.sdp!);
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));

        const conn = this.connections.get(fromUuid);
        if (conn) {
            while (conn.pendingCandidates.length > 0) {
                const cand = conn.pendingCandidates.shift();
                if (cand) await pc.addIceCandidate(new RTCIceCandidate(cand));
            }
        }

        const answer = await pc.createAnswer();
        answer.sdp = this.optimizeSDPLatency(answer.sdp);
        this.logSDP('Answer', answer.sdp!);
        await pc.setLocalDescription(answer);
        this.ws.send(JSON.stringify({
            type: 'msg',
            to: fromUuid,
            data: {
                type: 'answer',
                sdp: answer
            }
        }));
    }

    private optimizeSDPLatency(sdp: string): string {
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
                console.log("[WebRTC] H.264 코덱을 비디오 우선순위 1위로 고정했습니다.");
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

    async handleAnswer(fromUuid: string, sdp: RTCSessionDescriptionInit) {
        const conn = this.connections.get(fromUuid);
        if (conn) {
            await conn.pc.setRemoteDescription(new RTCSessionDescription(sdp));
            while (conn.pendingCandidates.length > 0) {
                const cand = conn.pendingCandidates.shift();
                if (cand) await conn.pc.addIceCandidate(new RTCIceCandidate(cand));
            }
        }
    }

    async handleIceCandidate(fromUuid: string, candidate: RTCIceCandidateInit) {
        const conn = this.connections.get(fromUuid);
        if (conn) {
            if (conn.pc.remoteDescription) {
                await conn.pc.addIceCandidate(new RTCIceCandidate(candidate));
            } else {
                conn.pendingCandidates.push(candidate);
            }
        }
    }

    sendInput(data: any) {
        for (const conn of this.connections.values()) {
            if (conn.dataChannel && conn.dataChannel.readyState === 'open') {
                conn.dataChannel.send(JSON.stringify(data));
            }
        }
    }

    closeConnection(targetUuid: string) {
        const conn = this.connections.get(targetUuid);
        if (conn) {
            if (conn.processorReader) {
                conn.processorReader.cancel().catch(() => { }); // 스트림 리더 종료
            }
            conn.pc.close();
            this.connections.delete(targetUuid);
        }
    }
}