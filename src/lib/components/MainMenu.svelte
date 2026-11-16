<script lang="ts">
 import type { App } from '#lib/services/app.svelte.js';
 let { app }: { app: App } = $props();
</script>

<section class="main-menu">
 <div class="party-confetti" aria-hidden="true">{#each Array(24) as _, i}<i style:--i={i} style:left={`${(i*37+9)%100}%`} style:top={`${(i*23+7)%100}%`}></i>{/each}</div>
 <h1 class="game-logo">POLY<span>TRIS</span><i>.</i></h1>
 <nav aria-label="메인 메뉴">
  <button onclick={() => app.start('single')}>싱글플레이</button>
  <button onclick={() => app.configure('versus')}>VS</button>
  <button onclick={() => app.configure('coop')}>CO-OP</button>
  <button onclick={() => app.open('leaderboard')}>기록</button>
  <button onclick={() => app.open('options')}>옵션</button>
 </nav>
</section>

<style>
 .main-menu { position:relative; isolation:isolate; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:clamp(24px,7vh,64px); width:100%; height:100%; }
 .game-logo { font-size:clamp(42px,10vw,108px); transform-origin:center; }
 nav { display:flex; flex-direction:column; gap:8px; width:min(280px,100%); }
 button { border:1px solid transparent; border-radius:2px; padding:12px 24px; background:transparent; color:#fff0d4; font-size:clamp(22px,3vh,28px); font-weight:750; letter-spacing:1px; }
 button:hover, button:focus-visible { background:#ffebcd; color:#493047; box-shadow:4px 4px 0 #a57669; transform:translate(-2px,-2px); }
 @media(max-height:480px) { .main-menu { gap:16px; } .game-logo { font-size:48px; } nav { gap:3px; } button { padding:7px 24px; font-size:20px; } }
</style>
