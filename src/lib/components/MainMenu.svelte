<script lang="ts">
 import type { App, Mode } from '#lib/services/app.svelte.js';
 let { app }: { app: App } = $props();
 let selected = $state<Mode>('single');
 const modes = {
  single: { name: '싱글 플레이', label: 'SOLO', description: '네 칸에서 시작하는 끝없는 도전.', rule: '줄을 지울수록 더 큰 블록이 등장합니다. 연속으로 줄을 지우며 콤보 기록을 이어가세요.' },
  versus: { name: '대전', label: 'VERSUS', description: '연속 콤보로 상대를 압박하세요.', rule: '콤보에 따라 상대의 난이도와 무관한 복잡한 블록을 보냅니다. 로컬 멀티플레이는 준비 중입니다.' },
  coop: { name: '협동', label: 'CO-OP', description: '같은 보드 위, 아슬아슬한 팀워크.', rule: '서로 조작하는 블록끼리도 충돌합니다. 공간을 나누고 호흡을 맞추세요. 로컬 멀티플레이는 준비 중입니다.' }
 };
</script>
<section class="title-screen">
 <div class="title-menu"><p class="eyebrow">BEYOND FOUR BLOCKS</p><h1 class="game-logo">POLY<span>TRIS</span><i>.</i></h1><p class="tagline">한 칸 너머의 도전</p>
 <div class="mode-select" role="group" aria-label="게임 모드">{#each Object.entries(modes) as [id, mode]}<button class:selected={selected === id} aria-pressed={selected === id} onclick={() => selected = id as Mode}><span class="menu-pointer" aria-hidden="true">▸</span>{mode.name}<small>{mode.label}</small></button>{/each}</div>
 {#if selected !== 'single'}<div class="player-count" role="group" aria-label="플레이어 수"><span>플레이어 수</span>{#each [2,3,4] as count}<button class:selected={app.playerCount === count} aria-pressed={app.playerCount === count} onclick={() => app.playerCount = count}>{count}인</button>{/each}</div>{/if}
 <button class="start-button" onclick={() => app.start(selected)}>시작하기 <span>↵</span></button><button class="options-button" onclick={() => app.open('options')}>게임 옵션</button></div>
 <div class="mode-stage"><div class="floating-piece" aria-hidden="true">{#each Array(25) as _, i}<i class:filled={[2,7,11,12,13,17].includes(i)} class:extra={i === 17}></i>{/each}</div><div class="mode-description"><span class="eyebrow">{modes[selected].label} / 4 → 5 → 6 → …</span><h2>{modes[selected].description}</h2><p>{modes[selected].rule}</p></div></div>
</section>
