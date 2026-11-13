<script lang="ts">
	import type { App } from '#lib/services/app.svelte.js';
	import type { Settings } from '#lib/services/settings.svelte.js';
	let { app, settings }: { app: App; settings: Settings } = $props();
</script>
<div class="page-heading"><div><p class="eyebrow">MAKE IT YOURS</p><h1>게임 옵션</h1></div><button class="secondary" onclick={() => app.open('home')}>← 메인으로</button></div>
<p class="intro">편안하게, 내 방식대로. 설정은 이 기기에 자동 저장됩니다.</p>
<div class="options-panel"><section class="panel"><h2>화면</h2><label class="setting-row"><span>착지 위치 표시<small>게임 미리보기에 블록의 착지 위치를 표시합니다.</small></span><input type="checkbox" bind:checked={settings.ghost} onchange={() => settings.save()} /></label><label class="setting-row"><span>화면 효과 줄이기<small>버튼의 움직임과 전환 효과를 줄입니다.</small></span><input type="checkbox" bind:checked={settings.reducedMotion} onchange={() => settings.save()} /></label></section><section class="panel"><h2>언어</h2><div class="setting-row"><span>표시 언어<small>추가 언어팩은 추후 제공됩니다.</small></span><span class="tag">한국어</span></div></section><section class="panel"><h2>입력 장치</h2><p>키보드 · 화면 터치 · 게임패드 지원 예정</p><p>키 설정과 사운드 옵션은 해당 기능 구현 시 추가됩니다.</p></section></div>
