# Polytris LAN 개발 서버

Node.js HTTP 서버와 `ws` 서버를 한 포트에 제공합니다. 게임 로직·영상·컨트롤러 입력은 이 서버에서 릴레이하지 않습니다. WebRTC 연결을 위한 시그널링과 방 상태, 채팅만 처리합니다.

컴퓨터 대전과 같은 기기의 로컬 멀티플레이는 Node 서버 없이도 동작합니다. VS / CO-OP의 방 만들기는 로컬 입력기와 QR 참가자를 같은 P1~P4 슬롯에 배정하며, Node 연결이 있으면 QR 초대를 함께 제공합니다.

## 빌드 후 단일 서버 실행

프로젝트 루트에서 다음을 실행합니다.

```sh
npm run build:server
cd server
node index.js
```

`build:server`는 Svelte 정적 빌드를 만든 뒤 `server/build`를 새 결과물로 교체합니다. 서버의 소스·설정은 건드리지 않습니다. `http://127.0.0.1:8100`에서 게임을 열며 API와 `ws://127.0.0.1:8100/ws`도 같은 포트를 사용합니다. 초대 URL도 호스트 LAN IP의 8100 포트입니다. Vite는 실행하지 않습니다. 실행 위치와 무관하게 index.js 옆의 build 폴더를 읽습니다.

Node와 프로젝트 의존성은 필요합니다. Electron 패키징과 별도 배포용 의존성 복제는 아직 수행하지 않습니다.

## 개발 중 분리 실행

프로젝트 루트에서 터미널 두 개를 사용합니다.

```sh
npm run dev:server
npm run dev
```

- Node 서버: `http://localhost:8101`, WebSocket: `ws://localhost:8101/ws`
- Svelte 개발 클라이언트: `http://localhost:8100`
- Vite가 `/api`와 `/ws`를 Node 서버로 프록시합니다. 클라이언트는 상대 경로로 API를 호출하고, 현재 페이지의 origin에서 WebSocket에 연결하면 됩니다.
- 기본 서버 바인딩은 `0.0.0.0`이며, 시작 시 호스트의 외부 IPv4 및 URL로 표현 가능한 IPv6 주소를 한 번 수집해 메모리에 유지합니다. IPv6 link-local 주소는 zone ID의 브라우저 URL 호환성 때문에 제외합니다.
- 개발 초대 URL은 `http://<LAN-IP>:8100/?room=<roomId>`입니다. 주소 목록에는 여러 NIC/VPN/가상 인터페이스가 있을 수 있으므로 사용할 네트워크 주소를 클라이언트에서 선택할 수 있습니다.
- `server/build/index.html`이 존재하면 `server/build`를 정적으로 제공합니다. 없으면 `/`는 개발 안내 JSON을 반환합니다. `npm run build:server`로 정적 빌드 복제를 수행합니다.

| 환경 변수 | 기본값 | 용도 |
| --- | --- | --- |
| `POLYTRIS_PORT` | 단일 서버 `8100`, `--dev` 실행 시 `8101` | HTTP + WS 포트 |
| `POLYTRIS_HOST` | `0.0.0.0` | 바인딩 주소 |
| `POLYTRIS_CLIENT_PORT` | 개발 시 `8100`, 정적 빌드가 있으면 서버 포트 | 초대 URL의 클라이언트 포트 |
| `POLYTRIS_SERVER_URL` | `http://127.0.0.1:8101` | Vite 프록시 대상; Vite 실행 시 적용 |

`npm run dev:server`는 `--dev`를 전달하므로 server/build가 있어도 개발용 8101 포트를 유지합니다. 포트를 변경하면 Node 및 Vite 설정을 함께 맞춥니다. 정적 호스팅 시에는 `POLYTRIS_CLIENT_PORT`를 생략하면 서버의 실제 포트가 사용됩니다. 현재 기본 바인딩은 IPv4이며, IPv6 주소에 직접 접속하려면 해당 환경에서 IPv6 바인딩이 필요합니다.

## HTTP API

| 요청 | 응답 |
| --- | --- |
| `GET /api/health` | `{ "ok": true }` |
| `GET /api/network` | 서버·클라이언트 포트, 호스트 NIC 주소 및 HTTP/WS URL 목록, localhost 주소 |
| `POST /api/rooms` | JSON `{ "mode": "coop" 또는 "versus", "playerCount": 2~4 }`; 방 생성 및 초대 URL 반환 |
| `GET /api/rooms/:roomId` | 공개 방 상태와 초대 URL; hostToken은 제외 |

`playerCount`는 호스트를 포함한 최대 수용 인원입니다. 클라이언트 로비는 4석을 준비하고 2~4명이 연결되면 시작합니다. 0번 슬롯은 호스트이며 참가자는 1번부터 사용합니다. 방 생성 응답 예:

```json
{
  "roomId": "abcdef123456",
  "mode": "coop",
  "playerCount": 3,
  "hostConnected": false,
  "slots": [
    { "playerId": 0, "connected": false, "generation": 0 },
    { "playerId": 1, "connected": false, "generation": 0 },
    { "playerId": 2, "connected": false, "generation": 0 }
  ],
  "joinUrls": ["http://192.168.0.10:8100/?room=abcdef123456"],
  "hostToken": "일회성 방 소유 권한 값"
}
```

QR에는 `joinUrls` 중 선택한 URL만 넣습니다. 호스트 권한 값은 초대 URL에 넣지 않고 생성한 클라이언트 메모리에서만 유지합니다. Node 서버는 QR 자체를 생성하지 않습니다. 내부망 주소가 없는 경우 `joinUrls`는 빈 배열입니다.

## WebSocket 메시지

모든 메시지는 JSON 텍스트이며, 하나의 WS는 하나의 방에만 참가합니다. 연결 후 5초 안에 `join`해야 합니다.

호스트가 먼저 참가합니다:

```json
{ "type": "join", "roomId": "abcdef123456", "role": "host", "hostToken": "생성 응답의 값" }
```

참가자는 방 ID와 최초 화면 크기를 보냅니다 (이전 클라이언트의 viewport 생략도 허용):

```json
{ "type": "join", "roomId": "abcdef123456", "role": "participant", "viewport": { "width": 390, "height": 844 } }
```

서버는 빈 슬롯 중 가장 낮은 번호를 배정하고 `joined`에 `playerId`, `generation`, `role`, `room`을 보냅니다. 호스트에는 `peer-joined` 이벤트도 전달됩니다. 방 전체에는 `room-state`가 전송됩니다. `peer-joined.viewport`는 호스트가 첫 영상 트랙을 만들기 전에 참가자 화면 비율을 반영하는 데 사용합니다. 이후 크기 변경과 viewer-ready, 메뉴 포인터는 WS remote-control을 사용합니다. WebRTC는 참조 구성과 같은 입력 채널 하나만 사용합니다. viewport는 각 축 160~7680 범위로 검증하며 접속 기록에 저장하지 않습니다.

호스트 → 특정 참가자:

```json
{ "type": "signal", "to": 1, "generation": 1, "signal": { "type": "offer", "sdp": "..." } }
```

참가자 → 호스트:

```json
{ "type": "signal", "to": 0, "signal": { "type": "answer", "sdp": "..." } }
```

ICE는 양쪽 모두 `signal: { "type": "ice", "candidate": RTCIceCandidate.toJSON() }` 형식으로 보냅니다. ICE 수집 종료는 `candidate: null`입니다. 호스트가 ICE를 보낼 때도 대상 슬롯과 generation을 지정합니다. 서버는 실제 WS에 배정된 `from`과 generation을 붙여 수신자에게 전달합니다. 참가자는 다른 참가자에게 시그널을 보낼 수 없습니다. 호스트가 offer를 만들고 참가자가 answer를 반환하는 순서입니다.

호스트가 현재 연결된 컨트롤러와 원격 참가자의 WebRTC 준비를 확인한 다음 `{ "type": "start" }`를 보내면 서버가 공통 시드를 한 번 발급하고 방 전체에 다음을 보냅니다. 호스트 외의 요청과 중복 시작, 호스트 혼자만 연결된 시작은 거부합니다. 비어 있는 나머지 슬롯은 경기 인원에서 제외합니다.

```json
{ "type": "match-start", "roomId": "abcdef123456", "match": { "id": "경기 ID", "seed": 123456789, "playerIds": [0, 1], "sequenceVersion": 1, "startedAt": "ISO 시각" } }
```

공개 방 상태와 `joined.room`에도 `match`가 포함됩니다 (시작 전에는 null). 참가자가 교체되어도 같은 시드와 경기 ID를 유지합니다. 클라이언트는 영상·데이터 채널이 준비된 슬롯만 시작 버튼에 반영하고, match-start의 공통 시드로 호스트 게임을 시작합니다. VS와 CO-OP 모두 이 연결을 사용합니다. 대전의 기본 순서는 [게임 진행 규칙](../docs/gameplay.md)을 따릅니다.

로컬 컨트롤러도 서버 슬롯을 먼저 점유합니다. 호스트만 다음 요청을 보낼 수 있으며 `requestId`로 응답/오류를 대응합니다. `playerId` 생략 시 가장 낮은 빈 자리를 선택합니다.

```json
{ "type": "claim-local", "requestId": "1", "playerId": 1 }
{ "type": "release-local", "requestId": "2", "playerId": 1, "generation": 1 }
```

응답은 `local-claimed` / `local-released`와 `requestId`, `playerId`, `generation`입니다. 공개 슬롯의 `owner`는 `local` / `remote` / null이며 로컬 점유도 `connected: true`입니다. 원격 참가자는 로컬 점유 자리에 들어갈 수 없습니다. 경기 시작 후에는 `match.playerIds`에 포함된 자리가 비었을 때만 로컬/원격 입력기로 교체할 수 있습니다. 실제 기기 이름과 키 배정은 호스트 클라이언트 안에서만 관리합니다.

시그널링 후에도 WS는 유지합니다:

```json
{ "type": "chat", "text": "안녕하세요" }
{ "type": "leave" }
```

채팅은 같은 방에만 브로드캐스트되며 `{ type, roomId, from, generation, text, timestamp }` 형식입니다. 본문은 일반 텍스트로 표시해야 합니다. 방에 채팅 이력을 저장하지 않으며 새 참가자에게 이전 채팅을 보내지 않습니다. 메시지는 최대 1,000자, 연결당 10초에 5개입니다. 오류는 `{ "type": "error", "code": "ROOM_FULL", "message": "..." }` 형태로 반환됩니다.

## 끊김과 슬롯 교체

- 참가자의 WS 종료 또는 `leave`: 즉시 슬롯을 비우고 호스트에 `{ type: "peer-left", roomId, playerId, generation, releaseAll: true }`를 전달합니다.
- 호스트 클라이언트는 이 이벤트로 해당 슬롯의 누름 상태를 해제하고 이전 RTCPeerConnection을 닫아야 합니다. 게임 상태·보관 블록·Canvas는 슬롯 기준으로 유지하여 다음 참가자가 이어받도록 합니다.
- 새 참가자는 누구든 빈 슬롯에 들어갈 수 있습니다. 사용자·기기 식별이나 이전 참가자 인증 없이 새 연결로 취급합니다.
- 교체 때마다 `generation`이 증가합니다. 호스트는 `peer-joined`의 새 generation으로 peer를 생성합니다. 이전 generation으로 발송된 시그널은 `STALE_GENERATION` 오류로 차단합니다.
- 서버는 15초마다 ping을 전송하고 다음 검사까지 pong이 없는 연결을 종료합니다. 물리적인 단절은 감지까지 최대 약 30초가 걸릴 수 있습니다. 클라이언트에서 종료를 확인한 경우 `leave` 또는 WS close로 더 빨리 해제할 수 있습니다.
- RTC만 실패하고 WS는 살아 있는 참가자는 호스트가 `{ "type": "drop-peer", "to": 1, "generation": 1 }`로 해당 슬롯을 해제할 수 있습니다. 참가자 요청은 거부하며, 현재 슬롯 generation과 일치해야 합니다. 해제 시 peer-left/releaseAll을 보내고 참가자 WS를 닫습니다.
- 호스트의 WS 종료: 방을 제거하고 참가자에게 `room-closed`를 보낸 뒤 연결을 종료합니다. 호스트 복구/마이그레이션은 현재 범위에 포함하지 않습니다.
- 생성만 하고 호스트가 연결하지 않은 방은 60초 후 제거합니다. 서버 종료 시 모든 방과 소켓을 정리합니다.

참가자의 IP·이름·계정·기기 ID·채팅·SDP를 파일/DB/접속 로그에 저장하지 않습니다. 연결 중 소켓, 슬롯 점유, generation 및 짧은 메시지 제한 카운터만 메모리에 둡니다. 네트워크 전송 자체는 OS와 소켓 라이브러리가 처리합니다. HTTP/WS 접속은 모든 Origin에서 허용합니다. ICE 설정 관리는 서버 PC로 제한합니다.

## 구현 구분과 검증

- `index.js`: CLI 실행, 설정, LAN 주소 출력, 종료 처리
- `network.js`: 호스트 주소 탐색 및 초대 URL
- `rooms.js`: 방·슬롯 상태, 시그널 스키마 검증
- `app.js`: HTTP API, 선택적 정적 호스팅, WS 라우팅 및 heartbeat
- `tests/server.test.mjs`: 실제 HTTP/WS 연결, 방 분리, 슬롯 교체, heartbeat, 정적 경로 검증

`npm test`로 기존 게임 테스트와 통합 테스트를 함께 실행합니다. 로컬 서버 포트를 열 수 있는 환경이 필요합니다. 실제 RTCPeerConnection, 참가자 페이지, 채팅 UI, QR UI와 VS 규칙은 연결되어 있습니다. [리모트 플레이 문서](../docs/remote-play.md)의 실행·전송 설정과 제한을 참고합니다. CO-OP는 한 공유 보드에서 2~4개 블록의 실시간 충돌을 호스트가 계산하고 공유 게임판을 참가자별 화면 비율의 영상으로 그려 전송하고 팀 오디오 소스는 공유합니다. Electron 패키징은 별도 단계입니다.

## 원격 화면 메타데이터

참가자는 `{type:"remote-control",control:{type:"viewer-ready"}}`, `{type:"remote-control",control:{type:"viewport",width:390,height:844}}`, `{type:"remote-control",control:{type:"pointer",x:0.5,y:0.25}}`를 보냅니다. 서버는 값과 참가자 역할을 검사하고 실제 소켓의 from/generation을 붙여 호스트에만 전달합니다. 호스트의 해당 메시지 발송은 거부합니다. 게임 버튼은 WebRTC input 채널로 즉시 발송하며 이 WS 경로에 포함되지 않습니다.

## WebRTC ICE 설정

게임 옵션 → 네트워크에서 STUN/TURN URL, username, credential을 저장합니다. `server/data/rtc-settings.json`에 영구 저장하며 저장 즉시 연결된 호스트와 참가자에게 전달하고 ICE 재협상을 진행합니다. 외부 접속 주소(http/https 및 필요 시 공개 포트)를 함께 저장하면 방의 초대 주소 선택 목록에 추가되며 해당 주소로 QR을 생성할 수 있습니다. 일반 API 및 WebSocket은 모든 Origin을 허용하지만 설정 조회·변경은 서버 PC에서만 가능합니다. 별도의 TURN 서버는 HTTP/WS 공개를 대신하지 않으므로 외부 참가 시 Node 포트도 접근할 수 있어야 합니다.
