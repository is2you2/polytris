<script lang="ts">
	import type { App, Mode } from '#lib/services/app.svelte.js';
	let { app }: { app: App } = $props();
	const modes: { id: Mode; name: string; title: string; description: string; tag: string }[] = [
		{ id: 'single', name: '싱글 플레이', title: '혼자서, 더 복잡하게', description: '익숙한 네 칸에서 시작하세요. 줄을 지울수록 더 낯선 모양이 찾아옵니다.', tag: '나만의 기록' },
		{ id: 'versus', name: '대전', title: '콤보로 보내는 한 수', description: '연속으로 줄을 지워 상대에게 복잡한 블록을 보내세요. 콤보가 곧 공격입니다.', tag: '로컬 네트워크 · 준비 중' },
		{ id: 'coop', name: '협동', title: '같은 편, 다른 생각', description: '하나의 보드, 서로 부딪히는 블록. 호흡을 맞추거나, 유쾌하게 엉켜보세요.', tag: '로컬 네트워크 · 준비 중' }
	];
</script>
<section class="hero"><div><p class="eyebrow">익숙한 규칙, 낯선 모양</p><h1>갈수록<br />모양이 <em>달라진다.</em></h1><p class="intro">속도보다 복잡함으로.<br />네 칸으로 시작하는 새로운 블록 퍼즐.</p></div><div class="poly-art" aria-hidden="true"><div class="art-grid">{#each Array(36) as _, i}<i class:lit={[7,8,13,14,15,20,21,26].includes(i)} class:mint={[7,8,13,14].includes(i)}></i>{/each}</div><strong>4 → 5 → 6 → ?</strong><small>한 칸 더, 새로운 가능성.</small></div></section>
<div class="section-heading"><h2>플레이 방식</h2><span>어떤 도전을 시작할까요?</span></div>
<div class="mode-grid">{#each modes as mode, i}<button class="mode-card" onclick={() => app.start(mode.id)}><span class="card-top">0{i + 1} / {mode.name}<span>↗</span></span><h3>{mode.title}</h3><p>{mode.description}</p><span class="tag">{mode.tag}</span></button>{/each}</div>
<aside class="rule-note"><span aria-hidden="true">↳</span><p><strong>블록은 커져도, 기본은 그대로.</strong> 4칸 블록을 기본으로, 난이도에 따라 더 큰 블록의 등장 확률과 최대 칸수가 올라갑니다.</p></aside>
