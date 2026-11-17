<script lang="ts">
 import type { Settings } from '#lib/services/settings.svelte.js';
 import type { App } from '#lib/services/app.svelte.js';
 import type { BotLevel } from '#lib/services/bot-planner.js';
 import PixelText from './PixelText.svelte';
 let { app, settings }: { app: App; settings:Settings } = $props();
 let computer=$state(true),local=$state(true);
 const levels:{id:BotLevel;name:string}[]=[{id:'easy',name:'쉬움'},{id:'normal',name:'보통'},{id:'hard',name:'어려움'}];
</script>
<section aria-labelledby="setup-title">
 <h1 id="setup-title"><PixelText text={app.mode==='versus'?'VS':'CO-OP'} /></h1>
 {#if app.mode==='versus'}
 <div class="setup-tabs" role="group" aria-label="대전 상대">
  <button class:selected={computer} aria-pressed={computer} onclick={()=>computer=true}><PixelText text="컴퓨터 대전" /></button>
  <button class:selected={!computer} aria-pressed={!computer} onclick={()=>computer=false}><PixelText text="멀티플레이" /></button>
 </div>
 {/if}
 {#if app.mode==='versus'&&computer}
 <div class="difficulty" role="group" aria-label="컴퓨터 난이도">{#each levels as level}<button class:selected={app.botLevel===level.id} aria-pressed={app.botLevel===level.id} onclick={()=>app.botLevel=level.id}><PixelText text={level.name} /></button>{/each}</div>
 <button class="start-button" onclick={()=>app.startComputer()}><PixelText text="시작" /></button>
 {:else}
 {#if app.mode==='versus'}<div class="connection-tabs" role="group" aria-label="플레이 방식"><button class:selected={local} aria-pressed={local} onclick={()=>local=true}><PixelText text="같은 화면" /></button><button class:selected={!local} aria-pressed={!local} onclick={()=>local=false}><PixelText text="다른 기기" /></button></div>{/if}
 <div class="player-count" role="group" aria-label="플레이어 수"><span><PixelText text="플레이어 수" /></span>{#each [2,3,4] as count}<button class:selected={app.playerCount===count} aria-pressed={app.playerCount===count} onclick={()=>app.playerCount=count}><PixelText text={`${count}인`} /></button>{/each}</div>
 {#if app.mode==='versus'&&local}<div class="local-inputs">{#each settings.players.slice(0,app.playerCount) as p,i}<span><PixelText text={`P${i+1} · ${[p.keyboard===null?'':`키보드 ${p.keyboard+1}`,p.gamepad===null?'':`패드 ${p.gamepad+1}`].filter(Boolean).join(' + ')||'입력 없음'}`} /></span>{/each}<button class="options-button" onclick={()=>app.open('options')}><PixelText text="입력 설정" /></button></div>{/if}
 <button class="start-button" disabled={app.mode==='versus'&&local&&settings.players.slice(0,app.playerCount).some(p=>p.keyboard===null&&p.gamepad===null)} onclick={()=>app.mode==='versus'&&local?app.startLocal():app.start(app.mode)}><PixelText text="시작" /></button>
 {/if}
 <button class="options-button" onclick={()=>app.open('home')}><PixelText text="돌아가기" /></button>
</section>
<style>
 section { display:flex; flex-direction:column; justify-content:center; gap:24px; width:min(560px,100%); height:100%; margin:auto; }
 h1 { margin:0 0 16px; text-align:center; font-size:64px; color:#fff0d4; }
 .connection-tabs { display:flex;gap:12px; }.connection-tabs button { flex:1;padding:10px;border:2px solid #775c80;background:#30213f;font-size:22px; }.local-inputs { display:flex;flex-wrap:wrap;justify-content:center;gap:10px 20px;font-size:18px; }.local-inputs .options-button { font-size:18px;padding:0; }button:disabled { opacity:.4; }
 .setup-tabs,.difficulty { display:flex; gap:12px; }
 .setup-tabs button,.difficulty button { white-space:nowrap; flex:1; border:2px solid #775c80; padding:16px 8px; border-radius:0; background:#30213f; font-size:28px; }
 button.selected { color:#21182f; background:#ffe66d; border-color:#fff3cf; box-shadow:4px 4px 0 #100d1c; }
 .options-button { border:0; background:transparent; padding:12px; font-size:24px; }
 .player-count { font-size:24px; }.player-count button { font-size:24px; white-space:nowrap; flex-shrink:0; }
 .start-button { margin-top:0; padding:14px 20px; font-size:28px; text-align:center; }
 @media(max-width:480px) { .player-count { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; } .player-count>span { grid-column:1/-1; text-align:center; margin-right:0; } .setup-tabs { flex-direction:column; } .setup-tabs button { font-size:26px; } .difficulty { gap:8px; } .difficulty button { font-size:24px; } }
 @media(max-height:650px) { section { gap:16px; } h1 { margin:0 0 8px; font-size:48px; } .setup-tabs button,.difficulty button { padding:10px 8px; } .options-button { padding:8px; font-size:22px; } }
 @media(max-height:480px) { section { gap:8px; } h1 { margin:0; font-size:40px; } .setup-tabs button,.difficulty button { padding:6px 8px; font-size:22px; } .start-button { padding:8px 16px; font-size:24px; } .options-button { padding:6px; font-size:20px; } }
</style>
