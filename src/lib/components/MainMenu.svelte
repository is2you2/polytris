<script lang="ts">
 import { tr } from '#lib/services/i18n.js';
 import { onMount } from 'svelte';
 import TitleBackdrop from './TitleBackdrop.svelte';
 import type { GameAudio } from '#lib/services/game-audio.js';
 import DemoPlay from './DemoPlay.svelte';
 import { createAttractMode, type DemoMode } from '#lib/services/attract-mode.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import PixelText from './PixelText.svelte';
 import type { App } from '#lib/services/app.svelte.js';
 let { app,settings,audio }: { app: App;settings:Settings;audio:GameAudio } = $props();
 let demo=$state<DemoMode|null>(null);
 onMount(()=>{
  const idle=createAttractMode(performance.now());let suppressUntil=0;
  function activity(event:Event){
   // Capture may consume the gesture before the page-level audio handler sees it.
   if(event.type==='keydown'||event.type==='pointerdown'||event.type==='touchstart'||event.type==='click')audio.unlock();
   const now=performance.now(),wasDemo=idle.activity(now);
   if(wasDemo){demo=null;suppressUntil=now+500;}
   if(wasDemo||now<suppressUntil){event.preventDefault();event.stopImmediatePropagation();}
  }
  const events=['keydown','keyup','pointerdown','pointerup','click','wheel','touchstart'];
  for(const type of events)window.addEventListener(type,activity,{capture:true,passive:false});
  function visibility(){idle.activity(performance.now());demo=null;}
  document.addEventListener('visibilitychange',visibility);
  const timer=setInterval(()=>{
   if(document.hidden)return;
   const gamepadActive=Array.from(navigator.getGamepads?.()??[]).some(pad=>pad&&(pad.buttons.some(button=>button.pressed)||pad.axes.some(axis=>Math.abs(axis)>.35)));
   if(gamepadActive){idle.activity(performance.now());demo=null;return;}
   demo=idle.tick(performance.now());
  },200);
  return ()=>{clearInterval(timer);for(const type of events)window.removeEventListener(type,activity,true);document.removeEventListener('visibilitychange',visibility);};
 });
 function quitGame() { window.polytrisDesktop?.quit(); }
</script>

<section class="main-menu" data-attract-demo={demo?true:undefined}>
 {#if demo}<DemoPlay initialMode={demo} {settings} {audio} />{/if}
 {#if !demo}<TitleBackdrop {settings} />{/if}
 <h1 class="game-logo"><PixelText text="POLY" /><span><PixelText text="TRIS" /></span><i><PixelText text="." /></i></h1>
 <nav aria-label={tr("메인 메뉴")}>
  <button onclick={() => app.start('single')}><PixelText text={tr("싱글플레이")} /></button>
  <button class="latin-menu" onclick={() => app.configure('versus')}><PixelText text="VS" /></button>
  <button class="latin-menu" onclick={() => app.configure('coop')}><PixelText text="CO-OP" /></button>
  <button onclick={() => app.open('leaderboard')}><PixelText text={tr("기록")} /></button>
  <button onclick={() => app.open('options')}><PixelText text={tr("옵션")} /></button>
  <button onclick={quitGame}><PixelText text={tr("게임 종료")} /></button>
 </nav>
 <button class="legacy-toggle" role="switch" aria-checked={settings.legacy} onclick={()=>{settings.legacy=!settings.legacy;settings.save();}}><PixelText text={tr("레거시 모드")} /><span>{settings.legacy?'ON':'OFF'}</span></button>
</section>

<style>
 .main-menu { position:relative; isolation:isolate; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:clamp(20px,5vh,48px); width:100%; height:100%; }
 .main-menu { overflow:hidden; }
 .game-logo { font-size:clamp(42px,10vw,108px); transform-origin:center; }
 nav { display:flex; flex-direction:column; gap:8px; width:min(360px,100%); }
 button { border:1px solid transparent; border-radius:2px; padding:10px 24px; background:transparent; color:#fff0d4; font-size:32px; font-weight:750; letter-spacing:1px; }
 .legacy-toggle{position:absolute;right:16px;top:16px;display:flex;align-items:center;gap:14px;font-size:18px;padding:8px 12px;background:#30213fcc;border:1px solid #8d647f}.legacy-toggle span{color:#ffe66d}.legacy-toggle[aria-checked="true"]{border-color:#a0f5bc}.legacy-toggle[aria-checked="true"] span{color:#a0f5bc}
 .latin-menu { font-size:40px; }
 button:hover, button:focus-visible { background:#ffebcd; color:#493047; box-shadow:4px 4px 0 #a57669; transform:translate(-2px,-2px); }
 @media(max-height:480px) { .main-menu { gap:12px; } .game-logo { font-size:44px; } nav { gap:2px; } button { padding:4px 24px; font-size:24px; } .latin-menu { font-size:28px; } }
 @media(max-height:380px) { .main-menu { gap:8px; } .game-logo { font-size:36px; } button { padding:2px 24px; font-size:22px; } .latin-menu { font-size:24px; } }
</style>
