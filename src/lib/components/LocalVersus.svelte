<script lang="ts">
 import { focusGame } from '#lib/services/focus.js';
 import { tr } from '#lib/services/i18n.js';
 import { onMount, untrack } from 'svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import type { GameAudio } from '#lib/services/game-audio.js';
 import type { ControllerMessage } from '#lib/services/controller-input.js';
 import { createControllerInput } from '#lib/services/controller-input.js';
 import { createGame } from '#lib/services/game.svelte.js';
 import { createVersusMatch } from '#lib/services/computer-match.js';
 import { createCanvasInput } from '#lib/services/canvas-input.js';
 import { createCanvasHost } from '#lib/services/canvas-host.js';
 import { presentCanvas, duelResolution } from '#lib/services/canvas-resolution.js';
 import { chooseBoardRows } from '#lib/services/board-profile.js';
 import { canvasPoint, hitTest } from '#lib/services/canvas-layout.js';
 import InputController from './InputController.svelte';
 let {app,settings,audio}:{app:App;settings:Settings;audio:GameAudio}=$props();
 const count=untrack(()=>app.playerCount),options={mode:'versus' as const,seed:1,rows:24,legacy:untrack(()=>settings.legacy)};
 const sounds=Array.from({length:count},(_,i)=>untrack(()=>audio.player(i)));
 const games=sounds.map(sound=>createGame(options,true,cue=>sound.play(cue)));
 let match=createVersusMatch(games,options.seed),paused=false;
 let root:HTMLDivElement,panels:HTMLDivElement[]=[],canvases:HTMLCanvasElement[]=[];
 let hosts:ReturnType<typeof createCanvasHost>[]=[];
 let status=$state<string[]>(games.map((_,i)=>tr("P{0} 로컬 대전",[i+1])));
 const pending=()=>games.some(game=>game.selectionPending);
 function reset(){
  if(match.results&&pending())return;
  options.seed=Math.floor(Math.random()*4294967296)>>>0;
  games.forEach(game=>game.restart());match=createVersusMatch(games,options.seed);paused=false;
 }
 function togglePause(){if(match.results)return;paused=!paused;games.forEach(game=>{if(paused)game.pause();else if(game.state.status==='paused')game.togglePause();});}
 function pause(){if(!paused&&!match.results)togglePause();}
 function visibleState(i:number){const state=games[i].state;if(!match.results&&paused)return {...state,status:'paused' as const};if(!match.results&&state.status==='over')return {...state,status:'running' as const};return state;}
 function exit(){if(!match.results||!pending())app.open('home');}
 const inputs=games.map((game,i)=>createCanvasInput({
  get state(){return visibleState(i);},get selectionPending(){return Boolean(match.results&&game.selectionPending);},get selectedBlockIndex(){return game.selectedBlockIndex;},
  act:a=>game.act(a),moveSelection:n=>game.moveSelection(n),selectBlock:n=>game.selectBlock(n),confirmSelection:()=>game.confirmSelection(),togglePause,pause,restart:reset
 },exit));
 const receivers=inputs.map((input,i)=>createControllerInput(message=>input.dispatch(message,performance.now()),()=>visibleState(i).status));
 function receive(player:number,message:ControllerMessage){receivers[player]?.(message);}
 function backgroundPause(){inputs.forEach(input=>input.dispatch({type:'releaseAll'},performance.now()));pause();}
 function target(i:number,event:PointerEvent){const surface=hosts[i]?.surfaces[0];if(!surface?.layout)return;const p=canvasPoint(canvases[i].getBoundingClientRect(),event.clientX,event.clientY,surface.width,surface.height);return hitTest(surface.layout.targets,p.x,p.y);}
 function pointerdown(i:number,event:PointerEvent){event.preventDefault();focusGame(canvases[i]);if(!inputs[i].ready(performance.now()))return;const t=target(i,event);if(t?.command==='pick-shape'&&t.selectionIndex!==undefined)games[i].selectBlock(t.selectionIndex);else if(t)inputs[i].dispatch({type:'command',command:t.command},performance.now());}
 onMount(()=>{
  hosts=games.map((_,i)=>createCanvasHost(canvases[i],panels[i],1,duelResolution));
  sounds.forEach(sound=>sound.monitor(true));
  const resize=()=>{
   hosts.forEach((host,i)=>{const r=panels[i].getBoundingClientRect(),ratio=window.devicePixelRatio;host.resize(0,r.width,r.height,ratio);canvases[i].dataset.playerId=String(i);presentCanvas(canvases[i],r,ratio,host.surfaces[0]);});
   options.rows=Math.min(...hosts.map(host=>chooseBoardRows(host.surfaces[0].width,host.surfaces[0].height,true)));
  };
  const observer=new ResizeObserver(resize);panels.forEach(panel=>observer.observe(panel));resize();reset();focusGame(canvases[0]);
  let frame=0,last=performance.now(),clock=0,endAge=0;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  function loop(now:number){
   const elapsed=Math.min(100,now-last);last=now;inputs.forEach(input=>input.tick(now));
   if(!paused&&!match.results){clock+=elapsed;games.forEach(game=>game.tick(elapsed));match.tick(elapsed);if(match.results)sounds.forEach((sound,i)=>sound.play({kind:match.results![i]==='WIN'?'win':match.results![i]==='LOSE'?'lose':'draw'}));}
   endAge=match.results?endAge+elapsed:0;
   const texts:string[]=[];
   games.forEach((game,i)=>{
    const state=visibleState(i),selection=Boolean(match.results&&game.selectionPending),eliminated=!match.results&&!paused&&game.state.status==='over';
    hosts[i].render(()=>({state,bestScore:0,ghost:settings.ghost,mode:'versus',localVersus:true,humanPlayers:true,playerId:i,playerCount:count,heading:`P${i+1}`,menuIndex:inputs[i].menuIndex,menuProgress:inputs[i].menuProgress(now),menuBlocked:Boolean(match.results&&pending()),eliminated,selectionPending:selection,selectedBlockIndex:game.selectedBlockIndex,result:match.results?.[i]??null,effects:game.effects,attack:game.attack,pressure:match.pressures[i],rotation:game.rotation,drops:game.drops,reducedMotion:settings.reducedMotion||reduced.matches,time:clock,endAge}));
    texts.push(tr("P{0} · {1}행 · {2}개 배치 · {3}",[i+1,game.state.board.length,game.state.pieces,selection?tr("최악의 블록 선택"):match.results?.[i]??(paused?tr("일시정지"):eliminated?tr("탈락"):tr("플레이 중"))]));
   });
   if(texts.some((text,i)=>text!==status[i]))status=texts;
   frame=requestAnimationFrame(loop);
  }
  frame=requestAnimationFrame(loop);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();hosts.forEach(host=>host.dispose());sounds.forEach((sound,i)=>{sound.stop();sound.monitor(i===0);});};
 });
</script>
<svelte:window onblur={backgroundPause} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)backgroundPause();}} />
<div class="local-versus" class:many={count>2} bind:this={root}>
 {#each games as game,i}<div class="canvas-game local-panel" bind:this={panels[i]}><canvas bind:this={canvases[i]} tabindex="0" aria-label={status[i]} onpointerdown={event=>pointerdown(i,event)} onpointermove={event=>{canvases[i].style.cursor=target(i,event)?'pointer':'default';}}>{tr("Canvas가 필요합니다.")}</canvas></div>{/each}
 <InputController {settings} playerCount={count} sendPlayer={receive} />
</div>
<style>
 .local-versus { position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:minmax(0,1fr);gap:4px;width:100%;height:100%;min-height:0; }
 .many { grid-template-rows:repeat(2,minmax(0,1fr)); }
 .local-panel { min-width:0;min-height:0; }
 @media(orientation:portrait) { .local-versus:not(.many) { grid-template-columns:minmax(0,1fr);grid-template-rows:repeat(2,minmax(0,1fr)); } }
</style>
