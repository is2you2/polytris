<script lang="ts">
 import { onMount } from 'svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { createGame } from '#lib/services/game.svelte.js';
 import { createCanvasHost } from '#lib/services/canvas-host.js';
 import { createCanvasInput } from '#lib/services/canvas-input.js';
 import { canvasPoint, hitTest, type CanvasCommand } from '#lib/services/canvas-layout.js';
 import { keyActions, gamepadActions } from '#lib/services/game-controls.js';
 import type { Action } from '#lib/services/game-rules.js';
 let { app, settings }: { app:App; settings:Settings } = $props();
 const game=createGame();
 const input=createCanvasInput(game,()=>app.open('home'));
 let canvas:HTMLCanvasElement;
 let container:HTMLDivElement;
 let host:ReturnType<typeof createCanvasHost>|undefined;
 let statusText=$state('싱글 플레이. 방향키 이동과 회전, Z 놓기, X 내리기, C 보관, Enter 일시정지.');
 const pointers=new Map<number,CanvasCommand>();
 let padWas=new Set<string>();
 const actions=new Set<CanvasCommand>(['left','right','down','rotate','rotateBack','drop','hold']);
 function command(command:CanvasCommand){
  if(app.mode!=='single'){if(command==='exit')app.open('home');return;}
  input.dispatch({type:'command',command},performance.now());
 }
 function releaseAll(){for(const id of pointers.keys())if(canvas?.hasPointerCapture(id))canvas.releasePointerCapture(id);pointers.clear();input.dispatch({type:'releaseAll'},performance.now());}
 function backgroundPause(){releaseAll();input.blur();}
 function keydown(event:KeyboardEvent){
  if(app.mode!=='single'){if(event.code==='Enter'||event.code==='Escape'){event.preventDefault();app.open('home');}return;}
  const now=performance.now();
  if(event.code==='Escape'){event.preventDefault();if(!event.repeat)command('pause');return;}
  if(event.code==='Enter'){event.preventDefault();if(!event.repeat)input.dispatch({type:'confirm'},now);return;}
  if(game.state.status!=='running'){
   if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(event.code)){
    event.preventDefault();input.dispatch({type:'navigate',direction:event.code==='ArrowUp'||event.code==='ArrowLeft'||event.shiftKey?-1:1},now);
   }
   return;
  }
  const action=keyActions[event.code];if(!action)return;
  event.preventDefault();if(!event.repeat)input.dispatch({type:'press',source:`key-${event.code}`,action},now);
 }
 function target(event:PointerEvent){
  const surface=host?.surfaces[0];if(!surface?.layout)return;
  const point=canvasPoint(canvas.getBoundingClientRect(),event.clientX,event.clientY,surface.width,surface.height);
  return hitTest(surface.layout.targets,point.x,point.y);
 }
 function pointerdown(event:PointerEvent){
  event.preventDefault();canvas.focus();const t=target(event);if(!t)return;
  canvas.setPointerCapture(event.pointerId);pointers.set(event.pointerId,t.command);
  if(actions.has(t.command))input.dispatch({type:'press',source:`pointer-${event.pointerId}`,action:t.command as Action},performance.now());
  else command(t.command);
 }
 function pointermove(event:PointerEvent){
  const t=target(event);canvas.style.cursor=t?'pointer':'default';
  if(!pointers.has(event.pointerId))return;
  const previous=pointers.get(event.pointerId);
  if(previous===t?.command)return;
  input.dispatch({type:'release',source:`pointer-${event.pointerId}`},performance.now());
  if(t&&actions.has(t.command)){pointers.set(event.pointerId,t.command);input.dispatch({type:'press',source:`pointer-${event.pointerId}`,action:t.command as Action},performance.now());}
  else pointers.set(event.pointerId,'pause');
 }
 function pointerup(event:PointerEvent){pointers.delete(event.pointerId);input.dispatch({type:'release',source:`pointer-${event.pointerId}`},performance.now());}
 function pollGamepad(now:number){
  let pad:Gamepad|undefined;
  try{pad=navigator.getGamepads?.().find((p):p is Gamepad=>Boolean(p?.connected));}catch{/* Other inputs remain available. */}
  const current=new Set<string>();
  if(pad){
   for(const binding of gamepadActions){
    const axis=binding.id==='left'?pad.axes[0]<-.5:binding.id==='right'?pad.axes[0]>.5:binding.id==='up'?pad.axes[1]<-.5:binding.id==='down'?pad.axes[1]>.5:false;
    if(!pad.buttons[binding.button]?.pressed&&!axis)continue;
    current.add(binding.id);if(padWas.has(binding.id))continue;
    if(app.mode!=='single'){if(binding.id==='a')app.open('home');continue;}
    if(game.state.status!=='running'){
     if(binding.id==='a')input.dispatch({type:'confirm'},now);
     else if(binding.id==='b'&&game.state.status==='paused')command('resume');
     else if(['left','right','up','down'].includes(binding.id))input.dispatch({type:'navigate',direction:['left','up'].includes(binding.id)?-1:1},now);
    }else input.dispatch({type:'press',source:`pad-${binding.id}`,action:binding.action},now);
   }
   if(pad.buttons[9]?.pressed){current.add('start');if(!padWas.has('start'))command('pause');}
  }
  for(const old of padWas)if(!current.has(old))input.dispatch({type:'release',source:`pad-${old}`},now);
  padWas=current;
 }
 onMount(()=>{
  game.loadRecord();game.restart();
  const mode=app.mode;
  host=createCanvasHost(canvas,container,mode==='single'?1:app.playerCount);
  const resize=()=>{const rect=container.getBoundingClientRect();releaseAll();host?.resize(0,rect.width,rect.height,window.devicePixelRatio,window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints>0);};
  const observer=new ResizeObserver(resize);observer.observe(container);resize();canvas.focus();
  let frame=0,last=performance.now(),previousStatus='';
  function loop(now:number){
   const elapsed=Math.min(100,now-last);last=now;
   pollGamepad(now);
   if(mode==='single'){input.tick(now);game.tick(elapsed);}
   host?.render(playerId=>({state:game.state,bestScore:game.bestScore,ghost:settings.ghost,mode,playerId,playerCount:mode==='single'?1:app.playerCount,menuIndex:input.menuIndex,pressed:input.activeActions(now)}));
   if(previousStatus!==game.state.status){previousStatus=game.state.status;statusText=mode!=='single'?'멀티플레이 연결 준비 중. Enter로 메인 메뉴.':game.state.status==='over'?`게임 오버. ${game.state.score}점. Enter 다시 시작, 방향키 메뉴 선택.`:game.state.status==='paused'?'일시정지. 방향키 메뉴 선택, Enter 확인.':'플레이 중. 방향키 이동과 회전, Z 놓기, X 내리기, C 보관, Enter 일시정지.';}
   frame=requestAnimationFrame(loop);
  }
  frame=requestAnimationFrame(loop);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();releaseAll();game.saveRecord();host?.dispose();host=undefined;};
 });
</script>
<svelte:window onkeydown={keydown} onkeyup={(event)=>input.dispatch({type:'release',source:`key-${event.code}`},performance.now())} onblur={backgroundPause} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)backgroundPause();}} />
<div class="canvas-game" bind:this={container}>
 <canvas bind:this={canvas} tabindex="0" aria-label={statusText} aria-describedby="canvas-status" onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onlostpointercapture={pointerup}>이 게임은 Canvas를 지원하는 환경이 필요합니다.</canvas>
 <span id="canvas-status" class="sr-only" role="status">{statusText}</span>
</div>
