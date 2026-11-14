# 리더보드: Steam을 기본 제공자로 사용

Steamworks가 점수의 영구 저장·정렬·전체/친구/내 주변 조회를 제공하므로, Steam 배포본의 기본 리더보드를 위한 별도 Node 서버는 만들지 않습니다. 현재 `server/`는 LAN 방과 시그널링 용도로 유지합니다. Steam이 임의의 Node 프로그램을 호스팅하는 방식이 아니라, Steam의 리더보드 API를 사용하는 구조입니다.

## 현재 구현

- 메인의 **파티 기록**에서 기록 화면으로 들어갑니다.
- 브라우저에서는 **이 기기 기록**으로 명시하고 완료한 싱글 플레이 상위 20판을 기기에 저장하며 상위 10판을 표시합니다. Steam 전체 순위로 표시하거나 다른 플레이어의 기록을 만들어 채우지 않습니다.
- 게임 오버 후 최대 칸수의 블록 후보에서 하나를 고르고 확정하면 한 번 저장/제출합니다. 확정 전에는 랭킹에 넣지 않습니다. 재시작 시 중복 저장하지 않으며, 기존 최고 점수의 저장 키는 유지합니다.
- `leaderboard.ts`는 기록 검증·저장과 제공자 계약을, `leaderboard.svelte.ts`는 화면 상태를 관리합니다. Steam 조회 실패는 오류로 표시하며 로컬 기록으로 바꿔 전체 순위처럼 표시하지 않습니다.
- Electron preload가 `window.polytris.leaderboard`를 노출하면 현재 실행 환경의 제공자가 Steam으로 전환됩니다. 개발용 인터페이스는 테스트로 검증했으며, 실제 Steamworks 네이티브 연결과 Steam 서버 제출은 아직 구현/검증하지 않았습니다.
- 현재 프로젝트에는 Electron 엔트리·Steam App ID·Steamworks 바인딩이 없습니다. 이 단계에서 임의 App ID나 퍼블리셔 키를 넣지 않습니다. 네이티브 바인딩 선정 시 해당 버전의 leaderboard API 지원을 확인해야 합니다.

## Steam 설정과 Electron 연결

1. 게임의 Steamworks App Admin에서 `polytris_solo_score_v1` 리더보드를 생성합니다.
2. Sort Method는 **Descending**, Display Type은 **Numeric**, Writes는 일반 클라이언트 업로드 방식으로 구성합니다. 커뮤니티에 표시하려면 Community Name도 설정합니다.
3. Electron main에서 Steamworks SDK를 실제 게임 App ID로 초기화합니다. SDK 호출과 네이티브 핸들은 main에 두고, preload/contextBridge를 통해 필요한 메서드만 공개합니다.
4. 해당 보드는 `FindLeaderboard`로 찾고, 업로드 시 **KeepBest**를 사용합니다. 조회에는 `DownloadLeaderboardEntries` 및 `GetDownloadedLeaderboardEntry`를 사용합니다.
5. main의 IPC 핸들러는 고정된 보드 이름, 허용된 조회 범위, 점수/세부값의 int32 범위를 검사합니다. Steam 사용자 ID는 main에서 확인하고 renderer가 임의 사용자 ID를 지정해 점수를 쓰게 하지 않습니다. native bigint 값은 renderer 계약에 맞춰 문자열로 변환합니다.
6. Steam 초기화가 성공했을 때만 브리지를 노출합니다. 브라우저/LAN 참가자 페이지에서는 Steam 리더보드에 직접 접근하지 않습니다.

preload 계약:

```ts
window.polytris.leaderboard = {
  // scope: global | friends | around-user, limit: 10
  list({ board, scope, limit }): Promise<LeaderboardEntry[]>,
  // details: v1 기본 기록 또는 v2 기본 기록 + 선택한 블록의 행 마스크 (최대 18개 int32)
  submit({ board, score, details }): Promise<{ changed: boolean; rank: number }>
};
```

`board`는 `polytris_solo_score_v1`로 고정합니다. 전체 TypeScript 계약은 `src/lib/services/leaderboard.ts`에 있습니다. 보드 내부 이름의 버전을 올려 점수 규칙이 달라진 과거 순위와 분리할 수 있습니다. Steam 점수는 int32이고, 기존 v1 세부값은 int32 네 개이며, 블록을 선택한 v2는 `[2, 제거줄, 최대줄콤보, 레벨, 칸수, 가로, 세로, 색상ID, ...행별 비트마스크]`입니다. 현재 최대 18개의 int32로 Steam의 64개 제한 안에 들어갑니다. `leaderboard-details.ts`의 encodeDetails/decodeDetails가 좌표·연결성·크기를 검증하고 복원합니다. preload의 list는 복원된 block을 엔트리에 포함합니다. 그림은 게임 내 리더보드의 BlockBadge가 그리며, Steam 커뮤니티 기본 표에 사용자 정의 그림이 자동으로 생기는 기능은 아닙니다.

현재 Steam 제출은 게임 종료 후 사용자가 블록을 선택·확정한 한 기록만 대상으로 합니다. Steam 보드에는 사용자당 한 엔트리가 있으므로 KeepBest로 최고 점수가 갱신되면 해당 판의 선택 블록도 함께 바뀝니다. 낮은 점수의 판은 로컬 이력에 남고 Steam 최고점 블록을 덮어쓰지 않습니다. 예전 브라우저 로컬 기록의 자동 업로드나 네트워크 실패 시 영구 재전송 큐는 구현하지 않았습니다. 실제 연동 시 Steam 계정 전환·오프라인·업로드 재시도 정책을 함께 정해야 합니다.

## 별도 서버를 추가하는 경우

Steam의 일반 클라이언트 업로드는 저장/정렬을 제공하며 게임 실행의 정당성을 검증하는 서비스는 아닙니다. 검증된 점수만 게시해야 한다면 **Trusted Writes**로 설정하고, 별도 서버에서 리플레이/입력 기록 등을 검증한 뒤 퍼블리셔 Web API `SetLeaderboardScore`로 제출합니다. 퍼블리셔 API 키는 배포되는 Electron/브라우저/내장 LAN 서버에 포함하지 않고 운영하는 검증 서버에만 둡니다.

Steam 외 플랫폼을 아우르는 순위도 필요해지면 독립 백엔드를 검토할 수 있습니다. 현재 Steam 배포 목표에서는 우선 Steam 리더보드가 저장소 역할을 맡습니다.

## 공식 근거

- [Steam Leaderboards](https://partner.steamgames.com/doc/features/leaderboards): 영구 순위, 세부값, KeepBest, 조회 기능
- [Steam 리더보드 설정 가이드](https://partner.steamgames.com/doc/features/leaderboards/guide): App Admin 설정
- [ISteamUserStats](https://partner.steamgames.com/doc/api/ISteamUserStats): SDK 업로드와 조회
- [ISteamLeaderboards Web API](https://partner.steamgames.com/doc/webapi/ISteamLeaderboards): Trusted Writes와 퍼블리셔 키를 사용하는 서버 제출


## 이번 판의 황당한 블록 수집

`block-collection.ts`는 4칸부터 시작합니다. 실제 조작 대상으로 등장한 active 블록을 수집하며 미리보기/난입 대기열은 아직 포함하지 않습니다. 홀드로 교환해 등장한 블록과 시작 위치에서 막혀 게임을 끝낸 블록도 포함합니다. 칸수가 현재 최대보다 커지면 기존 후보를 모두 교체하고, 작으면 무시합니다. 같은 칸수에서는 위치를 정규화하고 네 회전의 대표 키를 비교해 중복을 제거합니다. 반사는 비교 변환에 포함하지 않으므로 L/J나 S/Z처럼 회전으로 같아지지 않는 거울 모양은 별개입니다. 정사각형처럼 반사 자체가 같은 모양인 경우는 하나입니다.

게임 오버의 선택 UI는 Canvas에 그려지며, 방향키로 후보를 고르고 A/START/Enter로 확정합니다. 마우스·터치로 후보와 확정 버튼을 눌러도 됩니다. 후보가 많으면 6개씩 페이지를 나누며 전체 목록을 유지합니다. 로컬 리더보드는 선택 블록을 SVG 미니어처로 표시합니다. 예전 블록 없는 기록도 읽을 수 있습니다.
