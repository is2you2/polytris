# 호스트 중심 LAN 리모트 플레이

## 실행과 참가

개발은 `npm run dev:server`와 `npm run dev`를 각각 실행합니다. 정적 빌드는 `npm run build:server` 후 `cd server` → `node index.js`로 실행하며 게임·HTTP API·WebSocket을 8100 포트에서 제공합니다.

1. VS → 멀티플레이 → 방 만들기, 또는 CO-OP → 방 만들기로 들어갑니다.
2. 키보드/패드와 QR 참가자가 P2~P4의 같은 슬롯을 나누어 사용합니다. 로컬 입력기는 키보드 연결 버튼·해당 키 또는 패드 START로 참가합니다.
3. QR이나 주소로 들어온 참가자는 현재 페이지 origin의 WS를 통해 호스트와 시그널링합니다. 사용자·기기 식별 정보는 저장하지 않습니다.
4. 참가자의 영상과 입력 연결 준비가 끝나면 2~4명으로 시작합니다. 공통 시드·경기 명단을 서버가 발급하고 물리는 호스트에서 계산합니다.
5. Enter/가상 패드의 채팅 버튼으로 입력창을 엽니다. 채팅은 게임판에 잠시 겹쳐 표시하며 방 버튼에서 기록을 봅니다.

로컬 입력기와 원격 참가자는 혼합할 수 있습니다. VS는 로컬 참가자 수만큼 호스트 화면을 나누고 원격 화면은 숨겨 송출합니다. CO-OP는 공유 게임판 하나를 사용하며 호스트 화면은 하나, 원격 송출은 참가자별 비율로 렌더링합니다.

## works/webrtc.ts와의 동등성

송수신 설정은 사용자가 제공한 `works/webrtc.ts`의 원래 값과 호출 구조를 따릅니다. 이전에 추가한 실제 sender의 5Mbps 제한·적응형 품질 조정·코덱 API 우선순위·영상 만료 시간 검사·입력 스냅샷/주기 전송을 제거했습니다.

| 항목 | 현재 구성 |
| --- | --- |
| PC | iceServers는 서버에 저장한 ICE 목록(기본 빈 목록), iceTransportPolicy=all, bundlePolicy=max-bundle, rtcpMuxPolicy=require |
| 호스트 트랙 | 스트림의 트랙을 addTrack(track, stream)으로 추가 |
| 입력 | input 채널 하나, ordered=false / maxRetransmits=0; 논리 입력 이벤트를 JSON으로 즉시 발송 |
| 추가 송신 transceiver | video/sendonly 및 audio/sendonly를 별도로 생성 |
| 실제 video sender | 실험용 최대 1Mbps / 30fps; participant answer 적용 뒤 설정 |
| 추가 video sender | encodings=[{maxBitrate:5000,maxFramerate:30,networkPriority:high}], degradationPreference=maintain-framerate |
| 추가 audio sender | encodings=[{maxBitrate:64000,networkPriority:high}] |
| 수신 | offer 처리 전에 video/recvonly와 audio/recvonly 생성; video receiver에 jitterBufferTarget=0, 지원 시 playoutDelayHint=0; audio 버퍼는 기본값 |
| SDP | 원본과 동일하게 첫 video m-line의 H.264 payload를 앞에 배치. Opus fmtp 옵션 및 H.264 x-google-min-bitrate=2000 / x-google-max-bitrate=5000을 원본 문자열 처리 방식으로 추가 |
| 영상 표시 | MediaStreamTrackProcessor({track})의 기본 버퍼 사용. 마지막으로 도착한 프레임 하나를 보관하고 RAF마다 표시·close. 별도 timestamp/100ms 필터 없음 |
| 영상 대체 경로 | 무음 video 디코더, loadedmetadata에서 play, playing에서 RAF 표시. requestVideoFrameCallback 경로는 사용하지 않음 |
| 오디오 | 오디오 전용 MediaStream을 audio 요소에 연결해 play; 차단 시 click/keydown으로 재시도. 옵션의 볼륨 적용 유지 |
| 끊김 | disconnected / failed / closed에서 즉시 연결 정리. 이전 5초 유예·혼잡 시 파라미터 변경 없음 |

**원본의 별도 transceiver 설정 maxBitrate=5000은 유지합니다.** 이 값은 addTrack으로 생성한 실제 영상 sender가 아닌 별도의 트랙 없는 transceiver에 설정됩니다. 실제 트랙에는 별도의 실험 설정 VIDEO_BITRATE=1,000,000 bps와 STREAM_FPS=30 상한을 적용합니다. 브라우저가 이 설정을 거부하면 경고만 기록하고 다른 값으로 대체하지 않습니다. 이 구조와 SDP 결과는 원본 클래스를 직접 실행한 동등성 테스트로 비교합니다.

게임 Canvas 생성은 전송 계층 밖에 있으며 기존 30fps 캡처와 인원별 게임 상태를 유지합니다. 마이크·카메라는 사용하지 않습니다. 수신기에서는 게임 시뮬레이션을 실행하지 않습니다.

## 방 어댑터와 입력 분리

WebRTC를 원본처럼 입력 채널 하나로 유지하기 위해 화면 크기·viewer-ready·메뉴 포인터는 WS의 remote-control 메시지로 호스트에 전달합니다. Node는 영상·오디오나 실시간 게임 버튼을 릴레이하지 않습니다. 서버는 원격 메타데이터의 형식·역할을 검사하고 실제 소켓의 playerId/generation을 붙여 호스트에만 전달합니다. 참가자가 다른 슬롯을 사칭할 수 없습니다.

서버를 재시작하고 호스트·참가자 페이지를 새로 열어 새 방에서 테스트해야 변경된 경로를 사용합니다. Electron 패키징과 Steam Remote Play 장치 매핑은 별도입니다.

## 화면 크기

320 제한을 되돌렸습니다. 가로는 640×360, 세로는 360×640 상한 안에서 참가자의 창 비율을 맞춥니다. 1920×1080은 640×360, 390×844는 294×640입니다. 인코더용 짝수 크기로 내리며 작은 창은 확대 송출하지 않습니다. 최초 접속과 창 회전에 같은 크기 제한을 사용합니다.

Canvas의 픽셀 속성과 숨김 DOM·래퍼 크기를 동기화합니다. 로컬 화면은 별도로 표시 배율을 계산합니다. 참가자의 수신 Canvas도 같은 비율 계산으로 크기를 잡고 원본과 동일하게 수신 프레임을 해당 Canvas 크기로 그립니다. DOM 가상 패드는 영상 밖의 독립 레이어입니다.

## 연결 교체

호스트는 참가자별 PC를 만들고 참가자끼리는 연결하지 않습니다. WS는 시그널링 뒤에도 채팅·방 상태·슬롯 관리를 위해 유지됩니다. 참가자가 나가면 입력을 해제하고 PC를 닫으며, 빈 자리를 새 로컬/원격 컨트롤러가 이어받습니다. 경기 중 교체는 시작 명단의 슬롯으로 제한합니다. 호스트가 나가면 방 전체를 닫습니다.

## 검증과 범위

- remote-media 테스트: 원본 클래스를 직접 실행해 트랙/채널/transceiver 생성 순서·파라미터·수신 설정·SDP 결과 비교.
- remote-display 테스트: 원본과 같은 최신 도착 프레임 보관·자원 해제·별도 timestamp/age 필터 없음.
- server 테스트: remote-control 참가자 전용 릴레이·필드 검증·서버 소유 슬롯 ID, 방 분리·교체·정적 호스팅.
- 브라우저 테스트: 실제 영상/오디오·혼합 로컬/QR 참가·개별 입력·공유 협동 물리·화면 회전·슬롯 교체·호스트 종료.

로컬 브라우저 검증은 실제 Wi-Fi·물리 기기 지연을 대신하지 않습니다. WebRTC 내부 패킷 복구/디코더 버퍼는 애플리케이션의 최신 프레임 보관과 별개입니다. 호스트 창의 백그라운드 렌더링 제한도 캡처 속도에 영향을 줄 수 있습니다.

## 실제 영상 sender 제한 실험

참가자 answer를 적용한 뒤 실제 video track이 있는 RTCRtpSender에 최대 1,000,000 bps / 30fps를 설정합니다. 기존 encodings의 개수·rid 등은 보존하고 maxBitrate/maxFramerate만 갱신합니다. 오디오와 트랙 없는 참조 transceiver에는 이 실험 제한을 적용하지 않습니다. 조정 위치는 remote-media.ts의 VIDEO_BITRATE와 STREAM_FPS입니다. SDP 힌트 및 수신/표시 경로는 이번 실험에서 변경하지 않았습니다.

## 내부망 HTTP 초기화와 메뉴 글자

PixelText는 원래 글자를 기본으로 표시하고 픽셀 캔버스에 글자가 실제로 그려진 뒤에만 원래 글자를 숨깁니다. OffscreenCanvas/픽셀 읽기/글자 메트릭이 지원되지 않거나 읽은 픽셀이 비어 있으면 일반 글자로 대체합니다. 이 시각 효과의 실패가 페이지 초기화와 room 파라미터 처리까지 중단시키지 않도록 예외를 격리합니다. 게임 Canvas 안에서도 픽셀 글자 래스터화가 실패하면 일반 fillText를 사용합니다.

내부망 HTTP에서 데스크톱/모바일 뷰포트, 픽셀 읽기 거부·빈 픽셀·OffscreenCanvas 미지원 조건을 검증했습니다. 합성 실패를 주입한 수정 전 빌드에서는 초기화가 오류 페이지로 끝났고 수정 후에는 같은 조건에서도 참가 화면으로 진입했습니다. 이는 재현용 API 실패 조건이며 사용자 기기에서 발생한 최초 예외와 동일한지는 별도 확인이 필요합니다.

## ICE 서버 설정

옵션 → 네트워크에서 STUN/TURN URL(여러 URL은 줄바꿈), 사용자 이름, credential을 입력한 후 저장합니다. 빈 목록은 LAN 직접 연결 설정입니다. `stun:host:3478`, `turn:host:3478?transport=udp`, `turns:host:5349` 형식을 사용할 수 있습니다. Node는 `server/data/rtc-settings.json`에 저장하며 재시작 후에도 읽습니다. 이 파일은 Git에서 제외됩니다. 설정 관리는 서버 PC에서만 가능하며, 방에 연결된 호스트와 참가자에게 WebSocket으로 설정을 전달합니다. 변경은 새 WebRTC 연결에 적용됩니다. 기존 연결을 바꾸려면 재참가하세요.

HTTP 게임 API와 `/ws`는 접속자의 Origin이나 내부망 주소 여부로 차단하지 않습니다. 방 ID, 호스트 토큰, 메시지 검증과 인원 제한은 유지합니다. TURN은 영상·입력 연결을 중계하며 HTTP 페이지와 WebSocket 시그널링 서버를 공개해주지는 않습니다. 망 밖에서 참가하려면 Node 주소도 도달 가능하도록 포트 포워딩 또는 HTTP/WebSocket 프록시를 구성해야 합니다. HTTPS 페이지를 공개할 때는 프록시에서 WSS 업그레이드도 지원해야 합니다. 참가자에게 전달하는 TURN 계정은 브라우저에서도 읽을 수 있으므로 coturn의 관리 비밀키 대신 클라이언트용 계정을 사용합니다.
