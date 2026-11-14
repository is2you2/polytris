# 폴리트리스

4칸 블록으로 시작해 줄을 지울수록 더 큰 블록의 등장 확률과 최대 칸수가 증가하는 블록 퍼즐 게임입니다.

Steam 배포를 목표로 하는 Electron 게임이며, Svelte 클라이언트는 화면 전체를 사용하는 게임 UI로 구성합니다. 페이지 스크롤이나 라우트 이동 없이 메인 메뉴, 플레이, 옵션 화면을 전환합니다.

- `src/lib/components`: 게임 화면 컴포넌트
- `src/lib/services/*.svelte.ts`: 화면 상태와 설정
- `npm run dev`: 개발 실행
- `npm run check`: 타입 및 Svelte 검사
- `npm run build`: `build/`에 정적 클라이언트 생성
- `npm run preview`: 빌드 결과 확인

정적 빌드는 `vite.config.ts`의 `adapter-static`과 `+layout.ts`의 prerender 설정을 사용합니다. 결과물은 향후 Electron에 내장할 Node 서버에서 제공하며, 멀티플레이 서버는 별도로 연결합니다. Electron 패키징과 Steam 연동은 아직 구현되지 않았습니다.

메뉴는 마우스·터치와 방향키·Enter·Esc로 탐색합니다. 현재 플레이 화면은 미리보기이며 실제 게임 조작과 콤보 계산, 멀티플레이는 추후 구현합니다. 대전에서는 콤보로 상대 난이도와 무관한 복잡한 블록을 보내고, 싱글에서는 콤보를 기록합니다.
