# Canvas와 호스트 리모트 플레이

## 현재 구현

- 메인·옵션 화면은 Svelte, 인게임의 보드·HUD·보관·미리보기·일시정지·게임 오버는 모두 Canvas 2D로 표시한다. 가상 입력기는 게임 화면에 포함하지 않고 `InputController.svelte`의 독립적인 DOM 레이어로 겹쳐 표시한다. Canvas 스트림에는 입력기가 포함되지 않는다.
- `CanvasGame.svelte`는 싱글 세션의 수명, 렌더링 RAF와 Canvas 게임 메뉴의 포인터 처리를 관리한다. `InputController.svelte`는 게임이나 Canvas를 참조하지 않고 키보드·게임패드·DOM 터치를 수집한다.
- `canvas-renderer.ts`가 주어진 상태로 한 프레임 전체를 그린다. 게임 레이아웃과 게임 메뉴 히트 영역은 `canvas-layout.ts`가 생성한다. 좌표는 CSS 픽셀 단위로 계산하고 backing bitmap에는 DPR을 적용한다.
- `canvas-input.ts`는 로컬 이벤트와 향후 원격 입력이 공통으로 사용하는 호스트 입력 처리기다. 누르기/놓기, 반복 입력, 메뉴 선택, 일시정지는 렌더러와 분리되어 있다.
- `canvas-host.ts`는 선택한 플레이어 수(호스트 포함 1~4)에 맞춰 실제 HTMLCanvasElement를 생성한다. 0번만 표시하고 나머지는 화면 밖에서 숨긴다. 모든 Canvas는 같은 호스트 RAF에서 렌더링한다. CSS로 숨겨도 비트맵 생성과 캡처를 중단하지 않는다.
- `resize(playerId, width, height, dpr)`로 참가자의 화면 비율을 설정한다. 게임 좌표계와 보드 규칙은 영향을 받지 않는다. 모바일 패드의 위치는 각 기기의 DOM 컨테이너 화면비로 별도 계산한다. 가로에서는 좌우로 넓게, 세로에서는 아래쪽에 배치하며 START는 상단 중앙에 고정한다. 입력기는 화면 회전·포커스 상실·종료 시 누름 상태를 해제한다.
- `InputController.svelte`는 `send(ControllerMessage)` 콜백만 요구한다. 방향키·A/B/C·START에 대해 `{ type: 'press' | 'release', source, button }` 또는 `{ type: 'releaseAll' }`을 전달한다. Canvas 좌표·게임 상태·호스트 여부에 의존하지 않는다. 호스트는 콜백을 공통 입력 처리기에 연결하고, 참가자는 콜백을 DataChannel 송신에 연결한다. 수신 영상은 video로 표시하고 그 위에 동일한 입력기를 배치한다.
- `controller-input.ts`의 호스트 어댑터가 논리 버튼을 게임 동작이나 메뉴 동작으로 해석한다. 참가자는 일시정지 상태 등을 추측하거나 게임 로직을 실행할 필요가 없다. Canvas에서 모바일 패드를 다시 그리거나 패드의 화면 좌표를 전송하지 않는다.
- `capture(playerId, fps=30)`는 해당 Canvas의 MediaStream을 지연 생성하고 캐시한다. 종료 시 비디오 트랙을 stop하고 숨긴 Canvas도 제거한다. 여러 peer가 같은 트랙을 공유하면 peer 종료 시 host 소유 트랙을 임의로 stop하지 않는다.
- 멀티 모드에서 2~4인 선택과 인원별 Canvas 생성은 구현되어 있다. 현재는 모두 연결 준비 화면을 그린다. `server/`에 LAN 주소 탐색·방/슬롯 배정·호스트 전용 시그널 릴레이·채팅·끊김 확인 서버가 구현되어 있다. 클라이언트 연결, 원격 참가 페이지, RTCPeerConnection, 대전/협동 규칙은 아직 구현되지 않았다. 공통 경기 시드는 호스트의 start 메시지에 대해 발급하며, 대전 엔진은 기본 도형 순서와 난입 큐를 분리한다. [진행·공격 규칙](gameplay.md)을 참고한다. 서버 API와 메시지 규격은 [서버 개발 문서](../server/README.md)를 참고한다. 여러 싱글 보드를 협동이라고 취급하지 않는다.

## 다음 단계의 연결 순서

1. 호스트가 모드와 인원을 확정하고, 호스트 세션과 플레이어별 Canvas를 준비한다.
2. 내장 Node 서버가 정적 클라이언트와 방을 제공한다. 서버의 LAN 주소/QR로 참가자가 입장한다. 시그널 서버는 좌석 배정과 SDP offer/answer 및 ICE candidate 전달만 담당한다.
3. 참가자와 연결된 peer를 호스트가 고정된 playerId에 묶는다. 클라이언트가 입력 메시지에 담은 playerId를 신뢰해 다른 좌석을 조작하게 하지 않는다.
4. 호스트는 `capture(playerId)`의 트랙을 `RTCPeerConnection.addTrack`으로 전달한다. 참가자는 video로 수신 영상을 표시하며 로컬 게임 시뮬레이션은 실행하지 않는다. 게임 HUD는 영상에 포함하고, 입력기만 참가자 기기의 DOM 레이어로 표시한다.
5. 호스트와 참가자는 각자의 `InputController`를 이용한다. 참가자는 논리 버튼 눌림·해제 메시지만 DataChannel로 보내며, 호스트가 좌석에 해당하는 `controller-input.ts` 어댑터와 입력 처리기로 전달한다. 모바일 버튼의 터치 판정은 참가자 DOM에서 수행하므로 영상 해상도·레터박스·Canvas 좌표와 무관하다. Canvas의 일시정지 메뉴는 방향키·A/START로 조작할 수 있다.
6. 첫 구현은 작은 입력 메시지를 순서 보장 채널로 전달한다. `releaseAll`은 포커스 상실, 페이지 숨김, peer 종료 시 반드시 적용한다. 손실 허용 채널로 바꾸면 전체 버튼 상태·시퀀스 번호·짧은 입력 만료를 함께 도입해야 하며, 단순히 keyup을 유실시키지 않는다. 원격 데이터의 길이·유형·키·포인터 범위도 검증한다.
7. 협동의 공유 보드와 움직이는 모든 블록은 한 호스트 시뮬레이션에서 한 번만 갱신한다. 렌더링은 그 결과를 플레이어별 HUD로 투영한다. 플레이어 수만큼 시뮬레이션을 실행하거나 Canvas 렌더링 중에 물리를 진행하지 않는다.
8. 참가자 이탈과 세션 종료 시 입력 해제, peer 정리, 트랙/Canvas 정리를 수행한다.

호스트 내부 판정은 동기적으로 처리할 수 있지만 참가자가 느끼는 입력 전송·인코딩·네트워크·디코딩 지연은 남는다. 목표는 분산 상태 동기화와 롤백 복잡도를 줄이는 것이다. 호스트의 숨긴 참가자 화면은 렌더링을 유지해야 하며, Electron 실행 시 창 백그라운드 throttling 정책도 함께 설정해야 한다.

## 참고

- [사용자 제공 영상: mGBA 멀티플레이 구현](https://www.youtube.com/watch?v=aK79IBlGkWc)
- [같은 프로젝트의 개발 글](https://is2you2.github.io/posts/mgba-with-multiplayer/): 호스트의 화면/오디오 전송, 참가자의 입력 반환 구조와 영상 품질·지연의 관계를 설명한다. 이번 조사에서는 YouTube 자막 응답이 비어 있어 영상 메타데이터와 이 글을 확인했다.
- [Canvas captureStream](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/captureStream)
- [RTCPeerConnection addTrack](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/addTrack)
- [DataChannel 생성 옵션](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createDataChannel)

- 같은 기기에서 플레이하는 2~4인 로컬 VS와 플레이어별 키보드/게임패드 배정은 [로컬 멀티플레이 문서](local-multiplayer.md)를 참고한다. LAN의 원격 참가 화면과 구분한다.
