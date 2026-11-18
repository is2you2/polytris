<script lang="ts">
 import { tr } from '#lib/services/i18n.js';
 import type { App } from '#lib/services/app.svelte.js';
 import PixelText from './PixelText.svelte';
 let { app }: { app: App; settings:import('#lib/services/settings.svelte.js').Settings } = $props();
</script>
<section aria-labelledby="setup-title">
 <h1 id="setup-title"><PixelText text={app.mode==='versus'?'VS':'CO-OP'} /></h1>
 <button class="start-button" onclick={()=>{app.playerCount=4;app.start(app.mode);}}><PixelText text={tr("방 만들기")} /></button>
 <button class="options-button" onclick={()=>app.open('options')}><PixelText text={tr("입력 설정")} /></button>
 <button class="options-button" onclick={()=>app.open('home')}><PixelText text={tr("돌아가기")} /></button>
</section>
<style>
 section { display:flex; flex-direction:column; justify-content:center; gap:24px; width:min(560px,100%); height:100%; margin:auto; }
 h1 { margin:0 0 16px; text-align:center; font-size:64px; color:#fff0d4; }
 .options-button { border:0; background:transparent; padding:12px; font-size:24px; }
 .start-button { margin-top:0; padding:14px 20px; font-size:28px; text-align:center; }
 @media(max-height:650px) { section { gap:16px; } h1 { margin:0 0 8px; font-size:48px; } .options-button { padding:8px; font-size:22px; } }
 @media(max-height:480px) { section { gap:8px; } h1 { margin:0; font-size:40px; } .start-button { padding:8px 16px; font-size:24px; } .options-button { padding:6px; font-size:20px; } }
</style>
