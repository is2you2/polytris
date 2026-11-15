<script lang="ts">
 import BindingSettings from './BindingSettings.svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 let { app, settings }: { app: App; settings: Settings } = $props();
 let tab = $state('display');
</script>
<section class="options-screen"><div class="screen-heading"><div><h1>옵션</h1></div><button class="secondary" onclick={() => app.open('home')}>돌아가기 <kbd>Esc</kbd></button></div><div class="options-layout"><nav class="option-tabs" aria-label="옵션 분류"><button class:selected={tab === 'display'} onclick={() => tab = 'display'}>화면</button><button class:selected={tab === 'input'} onclick={() => tab = 'input'}>조작</button><button class:selected={tab === 'language'} onclick={() => tab = 'language'}>언어</button></nav><div class="option-content" class:input-options={tab === 'input'}>{#if tab === 'display'}<h2>화면 설정</h2><label class="setting-row"><span>착지 위치 표시</span><input type="checkbox" bind:checked={settings.ghost} onchange={() => settings.save()} /></label><label class="setting-row"><span>화면 효과 줄이기</span><input type="checkbox" bind:checked={settings.reducedMotion} onchange={() => settings.save()} /></label>{:else if tab === 'input'}<BindingSettings {settings} />{:else}<h2>표시 언어</h2><div class="setting-row"><span>한국어</span><span class="accent">선택됨</span></div>{/if}</div></div></section>
