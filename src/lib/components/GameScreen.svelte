<script lang="ts">
	import SingleGame from './SingleGame.svelte';
	import type { App } from '#lib/services/app.svelte.js';
	import type { Settings } from '#lib/services/settings.svelte.js';
	let { app, settings }: { app: App; settings: Settings } = $props();
	const names = { single: '싱글 플레이', versus: '대전', coop: '협동' };
	const settled: Record<number, string> = { 190:'mint',191:'mint',192:'mint',193:'purple',194:'purple',196:'orange',197:'orange',198:'orange',199:'orange',180:'mint',182:'purple',183:'purple',184:'purple',187:'blue',188:'blue',189:'blue',170:'mint',177:'blue',178:'blue' };
</script>
{#if app.mode === 'single'}
<SingleGame {app} {settings} />
{:else}
<div class="page-heading"><div><p class="eyebrow">PLAY / {names[app.mode]}</p><h1>{names[app.mode]}</h1></div><button class="secondary" onclick={() => app.open('home')}>← 메인으로</button></div>
<div class="notice"><strong>게임 화면 미리보기</strong><p>로컬 멀티 서버 연결은 준비 중입니다. 연결 기능이 구현되면 방 접속 주소와 QR 코드를 제공합니다.</p></div>
<div class="game-layout"><aside class="game-side"><div class="panel"><p class="eyebrow">LEVEL</p><strong class="stat">01</strong><p>최대 4칸 블록</p><hr /><p class="eyebrow">CLEARED LINES</p><strong class="stat">0 <small>줄</small></strong></div><div class="panel"><p class="eyebrow">COMBO</p><strong class="stat accent">0 <small>연속</small></strong><p>연속된 블록 배치에서<br />줄을 지우면 콤보가 쌓여요.</p></div></aside><div class="board" role="img" aria-label="조작 기능이 연결되지 않은 게임 보드 예시">{#each Array(200) as _, i}<div class="cell {settled[i] ?? ''}" class:mint={[24,33,34,35].includes(i)} class:ghost={settings.ghost && [154,163,164,165].includes(i)}></div>{/each}</div><aside class="game-side"><div class="panel"><p class="eyebrow">NEXT</p><div class="next-piece" aria-label="다음 블록 예시: 네 칸 정사각형">{#each Array(4) as _}<i></i>{/each}</div><span class="tag">4 CELLS</span></div><div class="panel"><h2>{app.mode === 'versus' ? '콤보가 곧 공격' : app.mode === 'coop' ? '함께 쌓는 한 판' : '콤보를 이어보세요'}</h2><p>{app.mode === 'versus' ? '콤보에 따라 상대의 현재 난이도와 무관하게 복잡한 블록을 보냅니다.' : app.mode === 'coop' ? '조작 중인 블록끼리도 충돌합니다. 서로의 이동 공간을 함께 살펴보세요.' : '싱글에서는 콤보를 기록합니다. 대전에서는 콤보가 복잡한 블록을 보내는 공격이 됩니다.'}</p></div></aside></div>
<div class="controls"><span>조작 예정</span><span><kbd>←</kbd> <kbd>→</kbd> 이동</span><span><kbd>↑</kbd> 회전</span><span><kbd>↓</kbd> 내리기</span><span><kbd>Space</kbd> 즉시 놓기</span><span>터치 · 게임패드 지원 예정</span></div>

{/if}
