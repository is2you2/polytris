<script lang="ts">
 import RtcSettings from './RtcSettings.svelte';
 import PixelText from './PixelText.svelte';
 import BindingSettings from './BindingSettings.svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 let { app, settings }: { app: App; settings: Settings } = $props();
 let tab = $state('display');
</script>
<section class="options-screen"><div class="screen-heading"><div><h1><PixelText text="옵션" /></h1></div><button class="secondary" onclick={() => app.open('home')}><PixelText text="돌아가기 " /><kbd><PixelText text="Esc" /></kbd></button></div><div class="options-layout"><nav class="option-tabs" aria-label="옵션 분류"><button class:selected={tab === 'network'} onclick={() => tab = 'network'}><PixelText text="네트워크" /></button><button class:selected={tab === 'display'} onclick={() => tab = 'display'}><PixelText text="화면" /></button><button class:selected={tab === 'sound'} onclick={() => tab = 'sound'}><PixelText text="소리" /></button><button class:selected={tab === 'input'} onclick={() => tab = 'input'}><PixelText text="조작" /></button><button class:selected={tab === 'language'} onclick={() => tab = 'language'}><PixelText text="언어" /></button></nav><div class="option-content" class:input-options={tab === 'input'}>{#if tab === 'display'}<h2><PixelText text="화면 설정" /></h2><label class="setting-row"><span><PixelText text="착지 위치 표시" /></span><input type="checkbox" bind:checked={settings.ghost} onchange={() => settings.save()} /></label><label class="setting-row"><span><PixelText text="화면 효과 줄이기" /></span><input type="checkbox" bind:checked={settings.reducedMotion} onchange={() => settings.save()} /></label>{:else if tab === 'sound'}<h2><PixelText text="음향" /></h2><label class="setting-row"><span><PixelText text="효과음" /></span><input aria-label="효과음 음량" type="range" min="0" max="1" step="0.05" value={settings.soundVolume} oninput={(event) => {settings.soundVolume=Number(event.currentTarget.value);settings.save();}} /><output>{Math.round(settings.soundVolume*100)}%</output></label>{:else if tab === 'network'}<RtcSettings />{:else if tab === 'input'}<BindingSettings {settings} />{:else}<h2><PixelText text="표시 언어" /></h2><div class="setting-row"><span><PixelText text="한국어" /></span><span class="accent"><PixelText text="선택됨" /></span></div>{/if}</div></div></section>

<style>
 input[type="range"] { width:min(220px,35vw); accent-color:#ff85b8; }
 output { min-width:4ch; text-align:right; font-size:20px; color:#ffe66d; }
</style>
