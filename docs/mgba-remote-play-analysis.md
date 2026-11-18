# mGBA 리모트 플레이 구조 비교

분석일: 2026-11-19. 아래 비교는 적용 전 상태입니다. 적용된 현재 구조는 [리모트 플레이 문서](./remote-play.md)의 mGBA 분석 적용 항목을 참고합니다. 비교 대상은 `../mgba_landing`의 실제 소스와 현재 폴리트리스입니다. ROM을 실행한 동일 기기 성능 비교는 하지 않았습니다. 아래에서 코드로 확인한 사실과 원인에 대한 가설을 구분합니다. mGBA의 실제 반응성이 좋다는 평가는 사용자가 제공한 관찰입니다.

`works/webrtc.ts`와 `../mgba_landing/src/lib/services/webrtc.ts`의 SHA-256은 동일합니다.

```
05641019ad1839b3bf5402aae72f256e4e40bf7187f8a216981bf03e714f1de5
```

## 확인한 전체 경로

mGBA:

```
입력 → DataChannel → setButton/C API
WASM 비디오 버퍼 → postFrame 확인 → 복사/putImageData
    → 고정 크기 Canvas → captureStream(30) → WebRTC
    → TrackProcessor 읽기 → 최신 한 장 교체 → RAF에서 표시/close
WASM PCM → JS 샘플 버퍼 → AudioBufferSource 예약/시간 보정
    → 플레이어별 MediaStreamDestination → WebRTC → audio 요소
```

폴리트리스:

```
입력 → DataChannel → 호스트 게임 서비스의 액션
호스트 RAF → 모든 참가자 게임 갱신 → 참가자별 전체 게임 화면 렌더링
    → 캔버스별 JS 30fps 판정/requestFrame → WebRTC
    → TrackProcessor 읽기 → 별도의 JS 30fps 판정 → 즉시 표시/close
효과음 이벤트 → Oscillator/노이즈 버퍼 → 플레이어별 믹서/출력
    → MediaStreamDestination → WebRTC → audio 요소
```

폴리트리스 수신부에 최근 넣었던 `setTimeout` 및 최신 프레임 보관 실험은 이미 제거된 상태입니다. mGBA의 최신 한 장 + RAF 방식과 그 타이머 실험은 서로 다릅니다.

## 주요 차이와 근거

| 항목 | mGBA | 현재 폴리트리스 | 해석 |
| --- | --- | --- | --- |
| 화면 | 수신 Canvas 240×160 고정. 호스트는 ROM의 getWidth/getHeight 사용 | 원격 최대 640×360/360×640. 참가자 비율·DPR에 맞춰 원본 크기 선택 | 640×360은 240×160의 6배 픽셀. 인코딩 비용·송신량이 반드시 6배라는 뜻은 아님 |
| 송출 캡처 | `captureStream(30)` | `captureStream(0)` + 각 화면을 그린 뒤 JS 제한기로 `requestFrame()` | 프레임 공급 시점을 결정하는 주체가 다름. 수동 캡처가 항상 더 빠르다는 근거는 없음 |
| 수신 표시 | 읽기 루프와 RAF 표시 루프 분리. 새 프레임은 이전 최신 프레임을 close하고 교체 | 읽기 루프에서 직접 그리며 별도 30fps 제한에 걸리면 폐기 | mGBA는 디스플레이 갱신 전에 여러 프레임이 오면 최신 한 장만 표시. 현재 구현은 제한 시각보다 조금 이른 프레임을 버릴 수 있음 |
| 영상 코덱 | SDP에서 H.264 payload 우선순위 변경 | 브라우저 기본 협상. 기존 로컬 테스트에서는 VP8 확인 | 실제 선택 코덱·인코더·디코더 구현 비교 필요. H.264가 모든 기기에서 빠르다고 단정할 수 없음 |
| 실제 영상 sender | addTrack으로 붙인 실제 sender에 setParameters 호출 없음 | 실제 video sender에 최대 4Mbps/30fps, maintain-framerate 및 high 우선순위 | mGBA의 빈 sender 설정과 실제 sender 설정을 혼동하면 비교가 틀림 |
| 수신 지연 힌트 | video receiver에만 0 요청, audio receiver는 기본값 | video와 audio 모두 0 요청. ontrack의 실제 receiver에도 적용 | 음성까지 영향을 받는 증상에서 우선 분리해 비교할 가치가 있는 차이 |
| 음성 공급 | PCM 묶음과 예약 재생 시각 보정 | 입력·게임 이벤트 시점의 효과음 합성 | PCM 재생 보정 로직을 효과음 엔진에 그대로 이식하면 지연을 추가할 수 있음 |
| 로컬 작업 | WASM 메모리에서 새 비디오 버퍼를 확인해 화면으로 복사. pthread/shared memory 구성 포함 | 게임 갱신·각 화면 렌더링·UI 상태 반영이 같은 메인 RAF 안에 있음 | 메인 스레드의 작업 분리와 반복 렌더링 비용을 측정할 필요가 있음 |
| 탭 복귀 | visibilityState가 visible이 되면 location.reload() | 입력 해제, 기존 연결 유지 | mGBA의 탭 복귀 후 회복에는 연결 재생성이 개입할 수 있음 |

### 근거 위치

- mGBA 캡처와 플레이어별 스트림: `../mgba_landing/src/lib/services/global.ts:528`.
- mGBA 영상 복사: `../mgba_landing/src/lib/components/+worker.svelte:312`.
- mGBA 수신 최신 프레임/RAF: `../mgba_landing/src/lib/services/webrtc.ts:173`.
- mGBA 코덱/SDP: 같은 파일의 `optimizeSDPLatency`, 약 325행 이후.
- mGBA 음성 receiver 기본값: 같은 파일 161~168행.
- mGBA 고정 수신 Canvas와 탭 복귀: `../mgba_landing/src/lib/components/+remote.svelte:95`, `:107`.
- 폴리트리스 캡처·렌더 순서: `src/lib/services/canvas-host.ts:34`.
- 폴리트리스 호스트 갱신 루프: `src/lib/components/NetworkHost.svelte:150` 전후.
- 폴리트리스 수신·표시: `src/lib/services/remote-display.ts`.
- 폴리트리스 실제 sender와 수신 힌트: `src/lib/services/remote-media.ts`.

## 음성에서 가져올 원리와 가져오면 안 되는 가정

mGBA의 PCM 재생은 다음과 같습니다.

- `CHUNK_FRAMES=1536`을 원래 에뮬레이터 sample rate로 예약합니다. 32768Hz라면 약 46.9ms, 48000Hz라면 32ms 분량입니다.
- `audioNextTime`이 현재보다 과거이거나 현재+100ms를 넘으면 기준 시각을 현재+40ms로 다시 맞춥니다.
- JS 샘플 배열이 넘치면 audioBufferCount를 0으로 초기화합니다.

따라서 지연이 커졌을 때 재생 기준을 재설정하는 정책은 참고할 가치가 있습니다. 다만 이미 예약한 AudioBufferSource를 취소하지 않으므로 음성 대기 전체가 엄격히 100ms 이하로 보장된다는 의미는 아닙니다.

주석의 “쌓인 모든 샘플을 긁어 모음”과 달리 실제 수집 루프에는 `chunksProcessed >= 1`에서 break가 있습니다. “오래된 샘플을 전부 비워 항상 최신 PCM을 재생한다”고 해석해서는 안 됩니다. 오버플로우 때도 앞부분만 이동시키는 것이 아니라 카운터를 0으로 초기화합니다.

폴리트리스는 이벤트가 발생하면 현재 AudioContext 시각에 효과음을 예약합니다. 같은 PCM 누적·재생 타임라인이 없으므로 mGBA의 40ms look-ahead를 그대로 더하는 방식은 적합하지 않습니다.

mGBA는 AudioContext에 `latencyHint:'interactive'`를 명시하고 폴리트리스는 생략하지만, 생략 시 기본값도 interactive입니다. 이 차이만으로 지연을 설명할 수 없습니다. 실제 환경의 baseLatency/outputLatency 및 수신 버퍼 통계가 필요합니다.

## 메인 스레드와 다인 송출

mGBA의 생성된 `mgba.js`에는 다음이 실제로 들어 있습니다.

- `new WebAssembly.Memory({ ..., shared:true })`
- `pthreadPoolSize=4`
- Emscripten pthread용 module Worker 생성

이는 멀티스레드 실행 기반의 존재를 확인해 줍니다. 그러나 현재 제공된 파일에는 C/C++ 소스가 없으므로, 각 게임 연산이 어떤 worker에서 얼마나 실행되는지까지 정적 분석만으로 확정할 수 없습니다. `+worker.svelte`라는 파일명만 보고 화면 복사와 Web Audio 스케줄러가 worker에서 실행된다고 판단하면 안 됩니다. 해당 Svelte 코드의 RAF·DOM·Canvas 조작은 메인 스레드에 있습니다.

폴리트리스에는 다음의 구체적인 반복 작업이 있습니다.

- 원격 송출이 30fps여도 원격 Canvas의 전체 렌더링은 호스트 RAF마다 실행됩니다. 60Hz 디스플레이에서는 대체로 두 번 그려 한 번 송출하는 구조입니다.
- 정적인 배경과 게임판 빈 칸도 다시 그립니다. 현재 partyBackdrop의 배경 내용은 정적이며, 계속 움직이는 배경이라고 해석해서는 안 됩니다.
- VS의 각 플레이어 화면에 나머지 플레이어의 미니 화면을 각각 그립니다. 인원이 늘면 같은 보드를 여러 번 표현하는 작업도 늘어납니다.

이것이 실제 지연 원인인지는 프로파일링이 필요하지만, 코드상으로 확인 가능한 최적화 지점입니다. 정적 레이어·미니 보드 캐시 및 원격 화면 렌더링 주기 분리를 먼저 검토할 수 있습니다. 캡처를 30fps로 제한하는 것과 렌더 작업을 30fps로 줄이는 것은 다른 일입니다.

이미 그린 것과 같은 픽셀을 다시 칠한다고 실제 영상 내용 전체가 바뀌는 것은 아닙니다. 그리기 횟수 증가를 그대로 네트워크 비트레이트 증가로 환산해서도 안 됩니다.

## 그대로 복제하면 안 되는 코드

1. **빈 transceiver의 bitrate 설정.** mGBA는 먼저 addTrack으로 실제 트랙을 추가한 다음 별도 sendonly video/audio transceiver를 만듭니다. `maxBitrate:5000`은 나중에 만든 빈 video sender에 설정됩니다. 단위도 5000bps이며, 이것을 실제 영상의 5Mbps 또는 5kbps 제한이라고 볼 수 없습니다. 현재 폴리트리스는 실제 video track이 있는 sender에 제한을 적용합니다.
2. **SDP 문자열을 모두 지연 제어로 해석하기.** mGBA는 H.264 순서를 바꾸고 Opus/H.264 fmtp에 여러 문자열을 붙입니다. 각 브라우저가 모든 항목을 실제 제어로 인정한다고 보장할 수 없습니다. 코덱 비교는 가능하면 setCodecPreferences로 한 변수만 바꿔 측정하는 편이 명확합니다.
3. **AudioContext의 interactive 명시.** 기본값과 같으므로 독립적인 성능 개선 근거가 아닙니다.
4. **연결 해제 처리.** closeConnection은 reader를 cancel하지만 RAF 루프가 검사하는 conn.processorReader를 비우지 않습니다. 익명 이벤트 리스너를 새 익명 함수로 remove하는 코드도 있어 기존 리스너가 제거되지 않습니다. 현재 폴리트리스의 명시적인 cleanup을 이 코드로 대체하면 안 됩니다.
5. **중복 수신 시작 가능성.** ontrack과 Remote 컴포넌트 onMount 모두 영상 처리·audio 요소를 시작할 수 있습니다. 실행 순서에 따라 중복 루프/재생이 생길 수 있어 참고 프로젝트 전체를 안정성의 정답으로 간주하면 안 됩니다.
6. **탭 복귀 때 전체 reload.** 세션을 새로 만들며 지연을 없애는 효과가 있을 수 있지만 게임 UX에 맞는 지속 연결 정책과 동일한 동작이 아닙니다.

## 우선 검증할 순서

각 실험은 같은 참가 기기·같은 화면 크기·같은 네트워크에서 한 항목만 바꿔야 합니다. 이미 바꾼 해상도·FPS·코덱·수신 정책을 한 번에 변경하면 효과를 구분하기 어렵습니다. 분석 단계에서는 아래 실험을 아직 실행하지 않았습니다.

| 순서 | 단독 비교 | 구분할 수 있는 것 |
| --- | --- | --- |
| 1 | P3/P4는 유지한 채 지연된 P2만 재참가하여 다시 P2 슬롯 사용 | 플레이어 번호의 문제와 오래 유지된 연결/버퍼 상태 문제 |
| 2 | 화면 크기는 유지하고 video 지연 힌트는 그대로, audio receiver만 브라우저 기본값과 비교 | mGBA와 다른 음성 지연 제어가 동반 지연·끊김에 영향을 주는지 |
| 3 | 수동 requestFrame 캡처와 mGBA 방식 captureStream(30) 비교 | 커스텀 캡처 시점·주기 판정의 영향 |
| 4 | 동일 캡처·송신 30fps에서 현재 즉시 표시와 최신 한 장/RAF 표시 비교 | 수신 읽기와 표시를 분리하는 효과. 별도 setTimeout 보관 실험과 혼동하지 않음 |
| 5 | 같은 해상도에서 H.264 우선과 기본 협상 비교 | 실제 선택 코덱·하드웨어 사용·동시 인코딩 자원 차이 |
| 6 | 원격 화면 전체 재렌더를 캡처 주기에 맞추고 정적 레이어/미니 화면 캐시 전후 비교 | 메인 스레드·그래픽 작업량의 영향 |

P2만 재참가한 뒤 P2가 빨라지면 연결의 경과 시간/적응 상태 쪽 가설이 강해집니다. 반대로 같은 기기의 새 P2 연결도 계속 느리다면 해당 화면의 생성·표시 경로와 번호별 작업을 더 조사해야 합니다. 새 연결이 빨라졌다는 것만으로 NACK 또는 특정 버퍼가 원인이라고 확정할 수는 없습니다.

두 프로젝트 모두 호스트는 플레이어 번호 순으로 화면 처리를 순회합니다. 따라서 “P4가 마지막 순서라서 빠르다”는 설명은 두 프로젝트의 차이를 입증하지 못합니다. 폴리트리스의 PC·캔버스·프레임 제한기·수신 표시 상태가 참가자별로 생성되는 것도 확인했으며, 하나의 최신 프레임 변수를 P2~P4가 공유하는 코드는 발견하지 못했습니다.

비교 시 encodeMs, packetSendDelayMs, video/audio jitterBufferMs, NACK/재전송, 음성 속도 보정뿐 아니라 실제 선택 코덱·encoder/decoderImplementation과 호스트 render 시간을 함께 기록해야 합니다. 로컬 루프백 테스트만으로 사용자의 다기기 Wi-Fi 동작을 대신하지 않습니다.

## API 의미 확인 자료

- [Canvas captureStream](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/captureStream): 자동 캡처와 frameRate=0의 수동 요청 구분.
- [AudioContext 생성 옵션](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/AudioContext): interactive 기본값과 실제 지연 확인의 필요성.
- [Emscripten pthread 지원](https://emscripten.org/docs/porting/pthreads.html): pthread Worker와 메인 브라우저 스레드 구분.
- [WebRTC setCodecPreferences](https://www.w3.org/TR/webrtc/#dom-rtcrtptransceiver-setcodecpreferences): 코덱 선호 순서를 지정하는 표준 API.

이 문서는 정적 구조 비교이며, mGBA의 안정성이 위 항목 중 하나 때문이라고 확정한 결과가 아닙니다. 분석 과정에서 두 프로젝트의 게임 동작 코드는 변경하지 않았습니다.
