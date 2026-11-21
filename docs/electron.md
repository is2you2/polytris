# Electron 실행과 배포

Electron 메인 프로세스가 기존 `server/app.js`를 직접 가져와 서버를 실행합니다. Svelte 정적 빌드는 `server/build/`에서 제공하고, Electron은 운영체제가 배정한 빈 포트의 `http://127.0.0.1:<port>`로 접근합니다. API·WebSocket·참가자용 페이지도 같은 포트를 사용합니다. 서버는 `0.0.0.0`에 바인딩하여 LAN QR 초대를 유지합니다. 참가자는 기존 PC·모바일 브라우저로 접속하며 Electron을 설치할 필요가 없습니다.

## 실행

```sh
npm install
npm run dev:electron
```

`dev:electron`은 `build:server`로 정적 클라이언트를 갱신한 뒤 창 모드로 실행합니다. Vite HMR을 사용하는 명령은 아닙니다. Electron 바이너리는 최초 실행 또는 패키징 때 다운로드될 수 있습니다.

이미 빌드가 있으면 `npm run start:electron`으로 바로 실행합니다. 기본은 전체 화면이며 F11로 창 모드와 전환합니다. `npm run start:electron -- --windowed`로 처음부터 창 모드로 시작할 수도 있습니다. `--devtools`를 추가하면 개발자 도구를 엽니다.

기본적으로 포트 `0`으로 요청하여 운영체제가 사용 가능한 포트를 배정합니다. Vite 개발 서버와 동시에 실행할 수 있고, 초대 주소·QR·WebSocket은 실제 배정된 포트를 사용합니다. `POLYTRIS_PORT` 환경변수로 특정 포트를 지정할 수도 있습니다. 명시한 포트가 사용 중이면 오류를 표시합니다. 독립 Node 개발 서버의 기본 포트는 변경하지 않습니다.

## 패키징

```sh
npm run pack:electron
npm run build:electron
```

출력은 `dist/electron/`입니다. `pack:electron`은 설치 파일 없이 실행 폴더를 만듭니다. Linux에서는 `dist/electron/linux-unpacked/polytris`를 실행합니다. Steam 업로드를 준비할 때도 해당 운영체제의 실행 폴더를 사용할 수 있습니다.

`build:electron`의 기본 대상은 Linux AppImage, Windows portable EXE, macOS ZIP입니다. 각 대상 운영체제에서 빌드·실행 검증하는 것을 권장합니다. Windows/macOS 서명·공증, Steam SDK·리더보드·실행 옵션 연동과 출시용 아이콘은 별도 출시 작업입니다. 현재 패키지에는 Electron 기본 아이콘이 사용됩니다.

`electron-builder.yml`은 앱 ID, 패키지 대상과 포함 파일을 관리합니다. 앱에는 `electron/`, 서버 JavaScript, `server/build/`, 운영 의존성만 포함합니다. 소스 트리·테스트·서버의 기존 `data/`·개인 STUN/TURN 인증 정보를 배포물에 넣지 않습니다.

## 데이터와 종료

- 시스템 언어 자동 선택은 Electron의 OS 우선 언어 목록을 사용하고, 저장된 사용자 선택을 우선 적용합니다.
- Electron 사용자 데이터 폴더의 `game-storage.json`에 기록·언어·옵션·튜토리얼 이력이 저장되므로 실행마다 포트가 바뀌어도 유지됩니다. 기존 일반 브라우저의 저장소와는 별도입니다.
- ICE 설정은 `<userData>/server/rtc-settings.json`에 저장하여 앱 설치 폴더가 읽기 전용이어도 변경·업데이트 후 유지됩니다. 기존 독립 Node 서버의 설정 파일은 자동으로 복사하지 않습니다.
- `POLYTRIS_USER_DATA_DIR`은 독립 프로필을 사용하는 테스트용 경로 재정의입니다.
- 메인의 게임 종료 버튼, 운영체제의 창 닫기 모두 내장 서버를 종료하고 WebSocket 참가자를 정리합니다. 같은 프로필의 중복 실행은 기존 창을 앞으로 가져옵니다.
- 정적 파일은 `file://` 대신 HTTP로 제공하므로 LAN 주소·동일 포트 WS·기존 ICE 설정 권한 검사가 유지됩니다.
- 호스트 창이 가려지거나 최소화되어도 원격 게임의 시뮬레이션·캔버스 송출이 느려지지 않도록 렌더러의 백그라운드 프레임 제한을 끕니다.
- 데스크톱 창은 `autoplayPolicy: no-user-gesture-required`로 데모 효과음의 사용자 제스처 제한을 해제합니다. 원격 참가자의 일반 브라우저 정책은 해당 브라우저의 설정을 따릅니다.

## 네이티브 연결 경계

렌더러는 Node 통합을 사용하지 않고 context isolation과 sandbox를 활성화합니다. `electron/preload.cjs`는 `window.polytrisDesktop.quit()`과 읽기 전용 시스템 언어 목록, 게임 전용 키의 저장·조회만 노출합니다. IPC는 지정된 로컬 게임 origin의 메인 프레임에서 온 요청만 허용하며 임의 파일·셸·일반 IPC 접근을 제공하지 않습니다. 일반 브라우저 참가자에게는 이 브리지가 없습니다. 향후 Steam 리더보드용 `window.polytris` 계약과도 분리되어 있습니다.

루트 권한의 CI에서만 실행 테스트를 위해 `--no-sandbox`가 필요할 수 있습니다. 제품 설정에서는 sandbox를 끄지 않으며 일반 사용자 권한으로 실행합니다.
