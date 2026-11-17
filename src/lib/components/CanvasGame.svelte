<script lang="ts">
 import type { GameAudio } from '#lib/services/game-audio.js';
 import { onMount, untrack } from 'svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { chooseBoardRows } from '#lib/services/board-profile.js';
 import { createGame } from '#lib/services/game.svelte.js';
 import { createCanvasHost } from '#lib/services/canvas-host.js';
 import { createCanvasInput } from '#lib/services/canvas-input.js';
 import { canvasPresentation } from '#lib/services/canvas-resolution.js';
 import { canvasPoint, hitTest, type CanvasCommand } from '#lib/services/canvas-layout.js';
 import InputController from './InputController.svelte';
 import { createControllerInput, type ControllerMessage } from '#lib/services/controller-input.js';
 let { app, settings, audio }: { app:App; settings:Settings;audio:GameAudio } = $props();
 const options={rows:24};
 const sounds=untrack(()=>audio.player(0));
 const game=createGame(options,true,cue=>sounds.play(cue));
 const input=createCanvasInput(game,()=>app.open('home'));
 let canvas:HTMLCanvasElement;
 let container:HTMLDivElement;
 let host:ReturnType<typeof createCanvasHost>|undefined;
 let statusText=$state('싱글 플레이. 방향키 이동과 회전, Z 놓기, X 내리기, C 보관, Enter 일시정지.');
 const receive=createControllerInput(message=>input.dispatch(message,performance.now()),()=>game.state.status);
 function controls(message:ControllerMessage){
  if(app.mode!=='single'){
   if(message.type==='press'&&(message.button==='a'||message.button==='start'))app.open('home');
   return;
  }
  receive(message);
 }
 function command(command:CanvasCommand){
  if(app.mode!=='single'){if(command==='exit')app.open('home');return;}
  input.dispatch({type:'command',command},performance.now());
 }
 function backgroundPause(){input.blur();}
 function target(event:PointerEvent){
  const surface=host?.surfaces[0];if(!surface?.layout)return;
  const point=canvasPoint(canvas.getBoundingClientRect(),event.clientX,event.clientY,surface.width,surface.height);
  return hitTest(surface.layout.targets,point.x,point.y);
 }
 function pointerdown(event:PointerEvent){
  event.preventDefault();canvas.focus();if(!input.ready(performance.now()))return;const t=target(event);if(t?.command==='pick-shape'&&t.selectionIndex!==undefined)game.selectBlock(t.selectionIndex);else if(t)command(t.command);
 }
 function pointermove(event:PointerEvent){canvas.style.cursor=target(event)?'pointer':'default';}
 onMount(()=>{
  game.loadRecord();
  const mode=app.mode;
  host=createCanvasHost(canvas,container,mode==='single'?1:app.playerCount);
  const resize=()=>{
   const rect=container.getBoundingClientRect(),ratio=window.devicePixelRatio;
   host?.resize(0,rect.width*Math.min(1,ratio),rect.height*Math.min(1,ratio));
   const surface=host?.surfaces[0];if(!surface)return;
   options.rows=chooseBoardRows(surface.width,surface.height);
   const display=canvasPresentation(rect.width,rect.height,ratio,surface);
   Object.assign(canvas.style,{width:`${display.width}px`,height:`${display.height}px`,left:`${display.left}px`,top:`${display.top}px`});
  };
  const observer=new ResizeObserver(resize);observer.observe(container);window.addEventListener('resize',resize);resize();game.restart();canvas.focus();
  let frame=0,last=performance.now(),previousStatus='',partyTime=0,endAge=0;
  const motionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
  function loop(now:number){
   const elapsed=Math.min(100,now-last);last=now;
   if(mode==='single'){input.tick(now);game.tick(elapsed);}
   if(game.state.status!=='paused')partyTime+=elapsed;
   endAge=game.state.status==='over'?endAge+elapsed:0;
   host?.render(playerId=>({state:game.state,bestScore:game.bestScore,ghost:settings.ghost,mode,playerId,playerCount:mode==='single'?1:app.playerCount,menuIndex:input.menuIndex,menuProgress:input.menuProgress(now),effects:game.effects,attack:game.attack,rotation:game.rotation,drops:game.drops,reducedMotion:settings.reducedMotion||motionQuery.matches,time:partyTime,endAge,selectionPending:game.selectionPending,selectedBlockIndex:game.selectedBlockIndex}));
   const announcement=`${game.state.status}:${game.selectionPending}:${game.selectedBlockIndex}:${game.state.board.length}`;
   if(previousStatus!==announcement){previousStatus=announcement;statusText=mode!=='single'?'멀티플레이 연결 준비 중. Enter로 메인 메뉴.':game.selectionPending?`게임 오버. 최대 ${game.state.collection.maxCells}칸 후보 ${game.selectedBlockIndex+1}/${game.state.collection.shapes.length}. 방향키로 블록 선택, Enter로 기록 확정.`:game.state.status==='over'?`게임 오버. ${game.state.score}점. 기록 확정 완료. Enter 다시 시작, 방향키 메뉴 선택.`:game.state.status==='paused'?'일시정지. 방향키 메뉴 선택, Enter 확인.':`플레이 중. ${game.state.board.length}행. 방향키 이동과 회전, Z 놓기, X 내리기, C 보관, Enter 일시정지.`;}
   frame=requestAnimationFrame(loop);
  }
  frame=requestAnimationFrame(loop);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('resize',resize);input.dispatch({type:'releaseAll'},performance.now());game.saveRecord();sounds.stop();host?.dispose();host=undefined;};
 });
</script>
<svelte:window onblur={backgroundPause} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)backgroundPause();}} />
<div class="canvas-game" bind:this={container}>
 <canvas bind:this={canvas} tabindex="0" aria-label={statusText} aria-describedby="canvas-status" onpointerdown={pointerdown} onpointermove={pointermove}>이 게임은 Canvas를 지원하는 환경이 필요합니다.</canvas>
 <InputController send={controls} {settings} />
 <span id="canvas-status" class="sr-only" role="status">{statusText}</span>
</div>
