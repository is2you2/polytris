<script lang="ts">
 import { onMount, untrack } from 'svelte';
 import type { DemoMode } from '#lib/services/attract-mode.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { createGame } from '#lib/services/game.svelte.js';
 import { createBotController } from '#lib/services/bot-controller.js';
 import { createVersusMatch } from '#lib/services/computer-match.js';
 import { createCanvasHost } from '#lib/services/canvas-host.js';
 import { presentCanvas } from '#lib/services/canvas-resolution.js';
 import PixelText from './PixelText.svelte';
 let {initialMode,settings}:{initialMode:DemoMode;settings:Settings}=$props();
 let mode=$state<DemoMode>(untrack(()=>initialMode)),status=$state('');
 let root:HTMLDivElement,panels:HTMLDivElement[]=[];
 let canvas=$state<HTMLCanvasElement>(null!);
 onMount(()=>{
  const host=createCanvasHost(canvas,root,4);
  host.surfaces.forEach((surface,i)=>{surface.canvas.className='demo-surface';if(i)panels[i].append(surface.canvas);});
  let games:ReturnType<typeof createGame>[]=[],bots:ReturnType<typeof createBotController>[]=[],match:ReturnType<typeof createVersusMatch>|undefined;
  let clock=0,roundAge=0,endAge=0,frame=0,last=performance.now();
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  function resize(){host.surfaces.forEach((surface,i)=>{if(mode==='single'&&i)return;const rect=panels[i].getBoundingClientRect();if(!rect.width||!rect.height)return;host.resize(i,rect.width,rect.height,devicePixelRatio);presentCanvas(surface.canvas,rect,devicePixelRatio,surface);});}
  function start(next:DemoMode){
   bots.forEach(bot=>bot.dispose());mode=next;roundAge=0;endAge=0;
   const seed=Math.floor(Math.random()*4294967296)>>>0;
   games=Array.from({length:mode==='single'?1:4},()=>createGame({mode,seed,rows:24},false));
   bots=games.map((game,i)=>createBotController(game,i===1?'normal':'hard'));
   match=mode==='versus'?createVersusMatch(games,seed):undefined;
  }
  start(mode);resize();const observer=new ResizeObserver(resize);panels.forEach(panel=>observer.observe(panel));
  function loop(now:number){
   const elapsed=Math.min(100,now-last);last=now;
   if(!document.hidden){
    clock+=elapsed;roundAge+=elapsed;
    games.forEach(game=>game.tick(elapsed));bots.forEach(bot=>bot.tick(elapsed));match?.tick(elapsed);
    const finished=mode==='single'?games[0].state.status==='over':Boolean(match?.results);endAge=finished?endAge+elapsed:0;
    if(endAge>3500||roundAge>90_000)start(mode==='single'?'versus':'single');
    host.render(i=>({state:games[i].state,bestScore:0,ghost:settings.ghost,mode,playerId:i,playerCount:games.length,menuIndex:0,spectator:true,localVersus:mode==='versus',heading:`CPU ${i+1}`,effects:games[i].effects,rotation:games[i].rotation,drops:games[i].drops,attack:games[i].attack,pressure:match?.pressures[i],result:match?.results?.[i]??null,reducedMotion:settings.reducedMotion||reduced.matches,time:clock,endAge}),games.map((_,i)=>i));
    status=games.map((game,i)=>`CPU ${i+1} · ${game.state.pieces}개 배치`).join(' / ');
   }
   frame=requestAnimationFrame(loop);
  }
  frame=requestAnimationFrame(loop);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();bots.forEach(bot=>bot.dispose());host.dispose();};
 });
</script>
<div class="demo-play" class:versus={mode==='versus'} bind:this={root} aria-label={`데모 플레이 · ${mode==='single'?'싱글':'4인 대전'} · ${status}`}>
 <div class="demo-screens">{#each [0,1,2,3] as i}<div class="demo-panel" class:hidden={mode==='single'&&i!==0} bind:this={panels[i]}>{#if i===0}<canvas bind:this={canvas}></canvas>{/if}</div>{/each}</div>
 <div class="demo-badge"><PixelText text="DEMO" /><span><PixelText text={mode==='single'?'SINGLE':'4 CPU · VS'} /></span></div>
</div>
<style>
 .demo-play{position:absolute;inset:0;background:#100d1c;z-index:10;pointer-events:none}.demo-screens{position:absolute;inset:0;display:grid;gap:6px}.versus .demo-screens{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}.demo-panel{position:relative;min-width:0;min-height:0;overflow:hidden}.demo-panel.hidden{display:none}.demo-panel :global(canvas){position:absolute;image-rendering:pixelated}.demo-badge{position:absolute;top:16px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:16px;padding:8px 16px;background:#191329df;border:2px solid #ffe66d;color:#ffe66d;font-size:24px;white-space:nowrap}.demo-badge>span{font-size:16px;color:#fff3cf}
</style>
