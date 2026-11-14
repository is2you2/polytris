<script lang="ts">
 import type { App, Mode } from '#lib/services/app.svelte.js';
 let { app }: { app: App } = $props();
 let selected = $state<Mode>('single');
 const modes = {
  single: { name: '싱글 플레이', label: 'SOLO PARTY', description: '혼자여도 파티는 시작됩니다.', rule: '천천히 쌓아보세요. 네 칸이 다섯 칸이 되고, 어느새 처음 보는 모양이 찾아옵니다.' },
  versus: { name: '대전', label: 'GIFT EXCHANGE', description: '이 모양, 친구에게 선물할까요?', rule: '콤보를 이으면 엉뚱한 블록이 친구에게 배달됩니다. 선물 교환은 준비 중이에요.' },
  coop: { name: '협동', label: 'CHAOS TOGETHER', description: '같은 편인데, 왜 자꾸 부딪히죠?', rule: '같이 쌓고, 서로 걸리고, 같이 웃어요. 시끌벅적한 협동 파티는 준비 중입니다.' }
 };
</script>
<section class="title-screen">
 <div class="party-confetti" aria-hidden="true">{#each Array(24) as _, i}<i style:--i={i} style:left={`${(i*37+9)%100}%`} style:top={`${(i*23+7)%100}%`}></i>{/each}</div>
 <div class="title-menu"><p class="eyebrow">A VERY SILLY BLOCK PARTY</p><h1 class="game-logo">POLY<span>TRIS</span><i>.</i></h1><p class="tagline">천천히 쌓고, 유쾌하게 망하기.</p>
 <div class="mode-select" role="group" aria-label="게임 모드">{#each Object.entries(modes) as [id, mode]}<button class:selected={selected === id} aria-pressed={selected === id} onclick={() => selected = id as Mode}><span class="menu-pointer" aria-hidden="true">✦</span>{mode.name}<small>{mode.label}</small></button>{/each}</div>
 {#if selected !== 'single'}<div class="player-count" role="group" aria-label="플레이어 수"><span>플레이어 수</span>{#each [2,3,4] as count}<button class:selected={app.playerCount === count} aria-pressed={app.playerCount === count} onclick={() => app.playerCount = count}>{count}인</button>{/each}</div>{/if}
 <button class="start-button" onclick={() => app.start(selected)}>시작하기 <span>✦</span></button><div class="menu-utilities"><button class="options-button" onclick={() => app.open('leaderboard')}>파티 기록 ✦</button><button class="options-button" onclick={() => app.open('options')}>게임 옵션</button></div></div>
 <div class="mode-stage"><div class="party-sticker" aria-hidden="true">이게 왜 나와?</div><div class="floating-piece" aria-hidden="true">{#each Array(25) as _, i}<i class:filled={[2,7,11,12,13,17].includes(i)} class:extra={i === 17}></i>{/each}</div><div class="mode-description"><span class="eyebrow">느긋한 속도 · 제멋대로인 모양</span><h2>{modes[selected].description}</h2><p>{modes[selected].rule}</p></div></div>
</section>
