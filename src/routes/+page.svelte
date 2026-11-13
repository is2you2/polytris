<script lang="ts">
	import { onMount } from 'svelte';
	import MainMenu from '#lib/components/MainMenu.svelte';
	import GameScreen from '#lib/components/GameScreen.svelte';
	import OptionsScreen from '#lib/components/OptionsScreen.svelte';
	import { createApp } from '#lib/services/app.svelte.js';
	import { createSettings } from '#lib/services/settings.svelte.js';
	import './app.css';
	const app = createApp();
	const settings = createSettings();
	onMount(() => settings.load());
	let content: HTMLElement;
	$effect(() => { app.screen; if (content) content.focus(); });
</script>
<svelte:head><title>POLYTRIS — 갈수록 모양이 달라진다</title><meta name="description" content="네 칸에서 시작해 더 복잡한 모양으로. 폴리트리스 블록 퍼즐 게임." /></svelte:head>
<div class="app-shell" class:reduced-motion={settings.reducedMotion}><header><button class="brand" onclick={() => app.open('home')} aria-label="폴리트리스 메인"><span aria-hidden="true">✣</span> POLYTRIS<em>.</em></button><nav aria-label="메인 메뉴"><button class:current={app.screen === 'home'} onclick={() => app.open('home')}>메인</button><button class:current={app.screen === 'options'} onclick={() => app.open('options')}>게임 옵션 ↗</button></nav></header><main bind:this={content} tabindex="-1">{#if app.screen === 'home'}<MainMenu {app} />{:else if app.screen === 'game'}<GameScreen {app} {settings} />{:else}<OptionsScreen {app} {settings} />{/if}</main><footer><span>POLYTRIS / 한 칸 너머의 재미</span><span>EARLY DEVELOPMENT · v0.0.1</span></footer></div>
