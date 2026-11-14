<script lang="ts">
 import type { App } from '#lib/services/app.svelte.js';
 let { app }: { app: App } = $props();
</script>

<section aria-labelledby="setup-title">
 <h1 id="setup-title">{app.mode === 'versus' ? 'VS' : 'CO-OP'}</h1>
 <div class="player-count" role="group" aria-label="플레이어 수">
  <span>플레이어 수</span>
  {#each [2, 3, 4] as count}<button class:selected={app.playerCount === count} aria-pressed={app.playerCount === count} onclick={() => app.playerCount = count}>{count}인</button>{/each}
 </div>
 <button class="start-button" onclick={() => app.start(app.mode)}>시작</button>
 <button class="options-button" onclick={() => app.open('home')}>돌아가기</button>
</section>

<style>
 section { display:flex; flex-direction:column; justify-content:center; gap:20px; width:min(320px,100%); height:100%; margin:auto; }
 h1 { margin:0 0 12px; text-align:center; font-size:42px; color:#fff0d4; }
 .options-button { border:0; background:transparent; padding:12px; }
</style>
