# 호스트 중심 LAN 리모트 플레이

## 실행과 참가

터미널 두 개에서 `npm run dev:server`, `npm run dev`를 실행합니다. 기본 Node 포트는 8101, Svelte 포트는 8100입니다. Vite는 `/api`와 `/ws`를 Node로 프록시합니다.

1. VS → 멀티플레이 → 다른 기기에서 2~4명을 정하고 시작합니다.
2. 호스트가 방을 만들고 Node가 시작 시 수집한 NIC 주소와 초대 QR을 표시합니다. 여러 NIC가 있으면 주소를 선택합니다. QR 또는 주소를 누르면 복사합니다. LAN 주소가 없으면 localhost만 표시하고 다른 기기에서는 접속할 수 없다고 안내합니다.
3. 참가자는 `http://<호스트 LAN IP>:8100/?room=<방 ID>`로 접속해 참가합니다. 현재 페이지 origin의 `/ws`로 연결하므로 QR에 별도의 WS 주소·호스트 비밀 토큰을 넣지 않습니다. 기본 경로에 query만 사용하므로 정적 빌드에서도 라우터 이동이 없습니다.
4. 호스트가 모든 참가자의 영상 및 데이터 채널 준비를 확인한 뒤 시작합니다. 서버가 발급한 공통 seed로 호스트의 게임들을 초기화합니다.
5. Enter 또는 모바일 가상 패드의 채팅 버튼으로 화면 아래 입력창을 엽니다. 전송 후 닫히며 Escape는 입력 취소입니다. 키보드 일시정지는 Escape, 패드/가상 입력기는 START를 사용합니다. 새 채팅은 자신의 게임판 아래쪽에 반투명하게 최대 3개 표시하고 6초 뒤 사라집니다. 방 버튼에서는 최대 50개의 현재 창 채팅 기록을 다시 볼 수 있습니다. 참가자의 나가기는 자기 컨트롤러만 해제하고, 호스트가 방을 나가면 전체 세션을 종료합니다.

`npm run build:server` 후 `cd server` → `node index.js`를 실행하면 `server/build`의 게임·API·WebSocket을 모두 8100 포트에서 제공합니다. 이때 Vite는 실행하지 않습니다. 개발용 `npm run dev:server`는 빌드 유무와 무관하게 8101 포트를 사용합니다. Electron에서는 나중에 Node를 함께 실행하고 `127.0.0.1:<포트>`를 열면 됩니다. 현재 Electron 패키징/프로세스 시작·종료 연결은 추가하지 않았습니다. 포트 변경은 [서버 문서](../server/README.md)를 참고합니다.

## 전송 구조

- Node: 호스트 자신의 NIC 탐색, 방·슬롯·generation, 시그널링, 채팅, 연결 끊김 검토만 담당합니다. 영상·오디오·입력을 Node로 릴레이하지 않습니다.
- 호스트: 하나의 브라우저에서 모든 VS 물리·점수·경험치·공격을 계산합니다. 플레이어 수만큼 Canvas를 생성하고 P1만 표시합니다. 숨긴 참가자 Canvas도 같은 RAF에서 렌더링합니다.
- WebRTC: 호스트 ↔ 참가자별 연결입니다. 4명이면 호스트에 3개, 각 참가자에는 호스트로 향하는 1개의 peer만 있습니다. LAN 용도로 외부 STUN/TURN 서버는 사용하지 않습니다.
- 상대 미리보기: 자신의 보드는 전체 화면 중앙을 유지하고 다른 플레이어 최대 3명의 보드를 오른쪽에 표시합니다. 넓은 화면은 2열/2행, 좁은 화면은 세로 배치를 사용합니다. 탈락자는 OUT으로 표시합니다.
- 영상/오디오: 해당 슬롯의 Canvas와 별도 Web Audio 믹스 트랙을 하나의 MediaStream으로 전송합니다. 참가자는 video.srcObject로 즉시 재생하며 게임 시뮬레이션을 실행하지 않습니다. 마이크·카메라는 사용하지 않습니다.
- 입력: 참가자의 키보드/게임패드/DOM 가상 패드는 논리 버튼만 전송합니다. 자신의 화면을 누른 메뉴 선택은 정규화한 포인터 좌표로 보내며, 호스트가 해당 슬롯의 현재 히트 영역과 0.5초 메뉴 준비 상태를 다시 검사합니다. 참여자가 전송한 playerId는 받지 않습니다.
- 가상 입력기는 참여자 DOM 레이어입니다. 영상에 포함되지 않으며 모바일 가로/세로 배치를 유지합니다.

현재 실제 경기 연결은 **VS**입니다. CO-OP의 공유 보드·움직이는 블록끼리의 충돌 규칙은 아직 구현하지 않았으며, 별도 VS 보드 여러 개를 협동으로 취급하지 않습니다. 같은 화면 멀티는 [로컬 입력 문서](local-multiplayer.md)를 참고합니다.

## 지연과 대기열 제어

| 항목 | 초기 설정/처리 |
| --- | --- |
| 참가자 비트맵 | 요청한 뷰포트 원본 크기, 최대 1920×1080 픽셀 예산; 크기 변경은 표시만 바꾸고 경기 행 수는 고정. 저해상도 논리 UI를 정수 배율로 그려 폰트 크기·픽셀 정렬 유지 |
| 캡처 | 최대 60fps; 호스트 RAF가 실제 생성 속도를 결정 |
| 영상 | 최대 8 Mbps, VP8 우선·다른 지원 코덱도 유지, contentHint=detail. 인코더 축소 배율 1 고정 |
| 전송 우선순위 | priority/networkPriority=high, maintain-resolution; 미지원 시 기본 연결을 유지 |
| 오디오 | 합성 결과 직접 전송, 최대 64 kbps, music 힌트; 마이크용 반향 제거/잡음 제거 경로를 사용하지 않음 |
| 적응 | 대역폭/CPU 제한 또는 평균 인코딩 20ms 초과가 이어지면 6 Mbps/45fps → 4 Mbps/30fps. 픽셀 해상도는 낮추지 않음 |
| 수신 | 지원되는 경우 jitterBufferTarget=0, 구형 playoutDelayHint=0을 요청 |
| 입력 채널 | unordered, maxPacketLifeTime=80ms. 메시지가 512 bytes 넘게 대기하면 새 스냅샷을 버리고 다음 최신 상태로 대체 |
| 입력 주기 | 이벤트 즉시 전송 + 40ms마다 최신 전체 버튼 상태 |
| 오래된 동작 | 버튼별 누름 카운터·시퀀스로 중복/역순을 무시하고, 150ms 넘게 지난 단발 동작은 뒤늦게 실행하지 않음 |
| 눌림 만료 | 300ms 동안 상태가 오지 않으면 held 입력 해제. 이동/한 칸 내리기만 현재 held 상태로 복구하고 착지·보관·START를 재실행하지 않음 |
| 제어 채널 | viewport·메뉴 포인터·수신 준비·혼잡 알림은 별도 순서 보장 채널. 채팅은 WS 사용 |

WebRTC의 프레임·비트레이트·버퍼 설정은 브라우저가 수용하는 최적화 요청이며, 지연 0이나 모든 환경의 지연 상한을 보장하지 않습니다. 별도 영상 재생 큐/MSE 버퍼를 만들지 않고, 실제 수신 버퍼가 오래 유지되면 송신 품질을 낮춥니다. 공개 인터넷 중계, 방화벽 우회와 TURN은 이번 LAN 구현에 포함하지 않습니다.

호스트 탭이 백그라운드에서 throttling되면 RAF와 캡처가 느려질 수 있습니다. 현재는 호스트 창을 활성 상태로 사용하며, Electron 패키징 시 backgroundThrottling 정책을 함께 설정해야 합니다. LAN HTTP에서 Gamepad API 또는 오디오 자동 재생이 제한되는 브라우저는 터치/키보드와 ‘소리 켜기’를 사용합니다. 원격 패드의 범용 지원은 신뢰되는 HTTPS 배포 및 실기기 검증이 필요합니다.

## 끊김과 교체

WS는 시그널링 후에도 유지합니다. peer-left, DataChannel 종료, ICE 실패 때 해당 슬롯의 입력을 해제하고 peer를 닫습니다. RTC 실패 상태로 WS만 남으면 호스트가 현재 generation을 지정해 서버에 슬롯 해제를 요청합니다. 이전 generation의 신호/해제 요청은 새 참가자에게 적용할 수 없습니다.

참가자가 나가도 해당 슬롯의 보드·점수·보관·공격 큐·Canvas는 유지합니다. 새 접속자는 가장 낮은 빈 슬롯을 배정받아 기존 게임의 최신 영상과 입력 권한을 이어받습니다. 개인 신원·기기 ID·접속/채팅 이력은 저장하지 않습니다. 호스트가 이탈하면 방을 닫으며 호스트 이동/복구는 제공하지 않습니다.

## 검증

- `tests/remote-input.test.mjs`: 손실·역순·중복·짧은 탭·오래된 단발 동작·held 만료·교체 컨트롤러·해상도 예산.
- `tests/multiplayer-layout.test.mjs`: 상대 보드 최대 3개 배치·중앙 유지·채팅 줄바꿈/투명도/만료·원본 캡처 배율과 포인터 좌표계.
- `tests/server.test.mjs`: 실제 HTTP/WS, 방 분리·generation·host 전용 슬롯 해제·정적 호스팅.
- 실제 Chromium peer 연결: LAN IP 초대, QR/주소 복사, 모바일 가상 패드, 영상 디코딩·오디오 파형, 채팅 텍스트 처리, 가로/세로 전환, 슬롯 교체, 호스트 종료. Vite+Node 분리 실행과 정적 빌드+Node 단일 포트 모두 검증.
- 4인 연결에서 호스트 peer 3개/참가자당 peer 1개와 플레이어별 서로 다른 영상·오디오 트랙을 검증. 실제 Wi-Fi/모바일 브라우저·Steam/Electron 환경은 별도 검증 대상.

## API 참고

- [송신 비트레이트와 프레임 설정](https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpSender/setParameters)
- [코덱 우선순위](https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpTransceiver/setCodecPreferences)
- [수신 jitter buffer target](https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpReceiver/jitterBufferTarget)
- [DataChannel 전송 옵션](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createDataChannel)
- [사용자 제공 mGBA 리모트 플레이 영상](https://www.youtube.com/watch?v=aK79IBlGkWc)
