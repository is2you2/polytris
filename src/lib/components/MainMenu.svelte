<script lang="ts">
 import PixelText from './PixelText.svelte';
 import type { App } from '#lib/services/app.svelte.js';
 let { app }: { app: App } = $props();
 // Connect this handler to the Electron preload bridge during desktop packaging.
 function quitGame() {}
</script>

<section class="main-menu">
 <div class="party-confetti" aria-hidden="true">{#each Array(24) as _, i}<i style:--i={i} style:left={`${(i*37+9)%100}%`} style:top={`${(i*23+7)%100}%`}></i>{/each}</div>
 <h1 class="game-logo"><PixelText text="POLY" /><span><PixelText text="TRIS" /></span><i><PixelText text="." /></i></h1>
 <nav aria-label="메인 메뉴">
  <button onclick={() => app.start('single')}><PixelText text="싱글플레이" /></button>
  <button class="latin-menu" onclick={() => app.configure('versus')}><PixelText text="VS" /></button>
  <button class="latin-menu" onclick={() => app.configure('coop')}><PixelText text="CO-OP" /></button>
  <button onclick={() => app.open('leaderboard')}><PixelText text="기록" /></button>
  <button onclick={() => app.open('options')}><PixelText text="옵션" /></button>
  <button onclick={quitGame}><PixelText text="게임 종료" /></button>
 </nav>
</section>

<style>
 .main-menu { position:relative; isolation:isolate; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:clamp(20px,5vh,48px); width:100%; height:100%; }
 .game-logo { font-size:clamp(42px,10vw,108px); transform-origin:center; }
 nav { display:flex; flex-direction:column; gap:8px; width:min(360px,100%); }
 button { border:1px solid transparent; border-radius:2px; padding:10px 24px; background:transparent; color:#fff0d4; font-size:32px; font-weight:750; letter-spacing:1px; }
 .latin-menu { font-size:40px; }
 button:hover, button:focus-visible { background:#ffebcd; color:#493047; box-shadow:4px 4px 0 #a57669; transform:translate(-2px,-2px); }
 @media(max-height:480px) { .main-menu { gap:12px; } .game-logo { font-size:44px; } nav { gap:2px; } button { padding:4px 24px; font-size:24px; } .latin-menu { font-size:28px; } }
 @media(max-height:380px) { .main-menu { gap:8px; } .game-logo { font-size:36px; } button { padding:2px 24px; font-size:22px; } .latin-menu { font-size:24px; } }
</style>
