<script lang="ts">
 import { tr, language, localeOptions, setLanguage, type Locale } from '#lib/services/i18n.js';
 import {onMount} from 'svelte';
 import PixelText from './PixelText.svelte';
 import BindingSettings from './BindingSettings.svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 let { app, settings,tab=$bindable('display') }: { app: App; settings: Settings;tab?:string } = $props();
 let keyboard2Available=$state(false);
 onMount(()=>{const media=window.matchMedia('(pointer:coarse)');const update=()=>{keyboard2Available=!media.matches&&navigator.maxTouchPoints===0;if(!keyboard2Available&&tab==='input')tab='display';};update();media.addEventListener('change',update);return()=>media.removeEventListener('change',update);});
</script>
<section class="options-screen"><div class="screen-heading"><div><h1><PixelText text={tr("옵션")} /></h1></div><button class="secondary" onclick={() => app.open('home')}><PixelText text={tr("돌아가기 ")} /><kbd><PixelText text="Esc" /></kbd></button></div><div class="options-layout"><nav class="option-tabs" aria-label={tr("옵션 분류")}><button class:selected={tab === 'display'} onclick={() => tab = 'display'}><PixelText text={tr("화면")} /></button><button class:selected={tab === 'sound'} onclick={() => tab = 'sound'}><PixelText text={tr("소리")} /></button>{#if keyboard2Available}<button class:selected={tab === 'input'} onclick={() => tab = 'input'}><PixelText text={tr("조작")} /></button>{/if}<button class:selected={tab === 'language'} onclick={() => tab = 'language'}><PixelText text={tr("언어")} /></button></nav><div class="option-content" class:input-options={tab === 'input'}>{#if tab === 'display'}<h2><PixelText text={tr("화면 설정")} /></h2><label class="setting-row"><span><PixelText text={tr("착지 위치 표시")} /></span><input type="checkbox" bind:checked={settings.ghost} onchange={() => settings.save()} /></label><label class="setting-row"><span><PixelText text={tr("화면 효과 줄이기")} /></span><input type="checkbox" bind:checked={settings.reducedMotion} onchange={() => settings.save()} /></label>{:else if tab === 'sound'}<h2><PixelText text={tr("음향")} /></h2><label class="setting-row"><span><PixelText text={tr("효과음")} /></span><input aria-label={tr("효과음 음량")} type="range" min="0" max="1" step="0.05" value={settings.soundVolume} oninput={(event) => {settings.soundVolume=Number(event.currentTarget.value);settings.save();}} /><output>{Math.round(settings.soundVolume*100)}%</output></label>{:else if tab === 'input'}<BindingSettings {settings} />{:else}<h2><PixelText text={tr("표시 언어")} /></h2><label class="setting-row"><span><PixelText text={tr("언어")} /></span><select aria-label={tr("언어 선택")} value={$language} onchange={event=>setLanguage(event.currentTarget.value as Locale)}>{#each localeOptions as locale}<option value={locale.id} lang={locale.tag}>{locale.name}</option>{/each}</select></label>{/if}</div></div></section>

<style>
 .options-layout{grid-template-columns:240px minmax(0,1fr)}
 .option-tabs button{white-space:normal;overflow-wrap:anywhere;padding:14px 12px}
 @media(max-width:800px){.options-layout{display:flex;flex-direction:column}.option-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:0 0 12px;border-right:0}.option-tabs button{font-size:20px;padding:10px 8px}}

 select{max-width:100%;padding:12px 16px;background:#30213f;color:#fff3cf;border:2px solid #93729d;font:inherit;font-size:24px;}
 input[type="range"] { width:min(220px,35vw); accent-color:#ff85b8; }
 output { min-width:4ch; text-align:right; font-size:20px; color:#ffe66d; }
</style>
