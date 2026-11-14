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
<svelte:window onkeydown={(event) => {
 if (app.screen === 'game' && app.mode === 'single') return;
 if (event.key === 'Escape' && app.screen !== 'home') { event.preventDefault(); app.open('home'); }
 if (['ArrowDown', 'ArrowUp'].includes(event.key) && !(event.target instanceof HTMLInputElement)) {
  const buttons = Array.from(content.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (buttons.length) { event.preventDefault(); const next = current < 0 ? (event.key === 'ArrowDown' ? 0 : buttons.length - 1) : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length; buttons[next].focus(); }
 }
}} />
<div class="app-shell" class:reduced-motion={settings.reducedMotion}>
 <div class="ambient" aria-hidden="true"></div>
 <main bind:this={content} tabindex="-1">{#if app.screen === 'home'}<MainMenu {app} />{:else if app.screen === 'game'}<GameScreen {app} {settings} />{:else}<OptionsScreen {app} {settings} />{/if}</main>
 <div class="system-bar"><span>{#if app.screen === 'game' && app.mode === 'single'}<kbd>Enter</kbd> 일시정지 · 확인{:else}<kbd>↑</kbd> <kbd>↓</kbd> 선택 <kbd>Enter</kbd> 확인 {#if app.screen !== 'home'}<kbd>Esc</kbd> 돌아가기{/if}{/if}</span><span>POLYTRIS <i></i> 개발 중 · 0.0.1</span></div>
</div>
