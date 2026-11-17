<script lang="ts">
 import type { GameAudio } from '#lib/services/game-audio.js';
 import { onMount, untrack } from 'svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { chooseBoardRows } from '#lib/services/board-profile.js';
 import { createGame } from '#lib/services/game.svelte.js';
 import { createComputerMatch } from '#lib/services/computer-match.js';
 import { createBotClient } from '#lib/services/bot-client.js';
 import { botProfiles } from '#lib/services/bot-planner.js';
 import { createCanvasHost } from '#lib/services/canvas-host.js';
 import { createCanvasInput } from '#lib/services/canvas-input.js';
 import { canvasPresentation, duelResolution } from '#lib/services/canvas-resolution.js';
 import { canvasPoint, hitTest } from '#lib/services/canvas-layout.js';
 import { createControllerInput, type ControllerMessage } from '#lib/services/controller-input.js';
 import type { Action, GameState } from '#lib/services/game-rules.js';
 import InputController from './InputController.svelte';
 let { app, settings, audio }:{app:App;settings:Settings;audio:GameAudio}=$props();
 const options={mode:'versus' as const,seed:1,rows:24};
 const sounds=untrack(()=>audio.player(0)),cpuSounds=untrack(()=>audio.player(1));
 const you=createGame(options,true,cue=>sounds.play(cue)),cpu=createGame(options,false,cue=>cpuSounds.play(cue));
 let match=createComputerMatch([you,cpu],options.seed);
 let host:ReturnType<typeof createCanvasHost>|undefined,client:ReturnType<typeof createBotClient>|undefined;
 let canvas:HTMLCanvasElement,container:HTMLDivElement;
 let clock=0,nextDecision=0,nextAction=0,requesting=false,generation=0,expected='',actions:Action[]=[];
 let statusText=$state('컴퓨터 대전');
 const level=$derived(app.botLevel),levelLabel=$derived({easy:'쉬움',normal:'보통',hard:'어려움'}[level]);
 function signature(state:GameState){return `${state.pieces}:${state.active.x}:${state.active.y}:${state.active.cells.map(c=>`${c.x},${c.y}`).join(';')}:${state.incoming.length}`;}
 function reset(){
  generation++;options.seed=Math.floor(Math.random()*4294967296)>>>0;
  you.restart();cpu.restart();match=createComputerMatch([you,cpu],options.seed);
  clock=0;nextDecision=botProfiles[level].delayMs;actions=[];expected='';requesting=false;
 }
 function pause(){if(!match.result){you.pause();cpu.pause();}}
 function togglePause(){if(match.result)return;you.togglePause();if(you.state.status==='paused')cpu.pause();else if(cpu.state.status==='paused')cpu.togglePause();}
 const port={get state(){return you.state;},get selectionPending(){return you.selectionPending;},get selectedBlockIndex(){return you.selectedBlockIndex;},moveSelection:(n:number)=>you.moveSelection(n),selectBlock:(n:number)=>you.selectBlock(n),confirmSelection:()=>you.confirmSelection(),act:(action:Action)=>you.act(action),pause,togglePause,restart:reset};
 const input=createCanvasInput(port,()=>app.open('home'));
 const receive=createControllerInput(message=>input.dispatch(message,performance.now()),()=>you.state.status);
 function controls(message:ControllerMessage){receive(message);}
 function target(event:PointerEvent){const surface=host?.surfaces[0];if(!surface?.layout)return;const point=canvasPoint(canvas.getBoundingClientRect(),event.clientX,event.clientY,surface.width,surface.height);return hitTest(surface.layout.targets,point.x,point.y);}
 function pointerdown(event:PointerEvent){event.preventDefault();canvas.focus();if(!input.ready(performance.now()))return;const t=target(event);if(t?.command==='pick-shape'&&t.selectionIndex!==undefined)you.selectBlock(t.selectionIndex);else if(t)input.dispatch({type:'command',command:t.command},performance.now());}
 function think(){
  if(requesting||!client||clock<nextDecision||cpu.state.status!=='running'||match.result)return;
  requesting=true;const version=generation,key=signature(cpu.state);
  void client.request(cpu.state,level).then(plan=>{
   if(version!==generation)return;requesting=false;
   if(match.result||signature(cpu.state)!==key){nextDecision=clock;return;}
   actions=plan?.actions??['drop'];expected=key;nextAction=clock;
  });
 }
 onMount(()=>{
  client=createBotClient();host=createCanvasHost(canvas,container,1,duelResolution);
  const resize=()=>{const rect=container.getBoundingClientRect(),ratio=window.devicePixelRatio;host!.resize(0,rect.width,rect.height,ratio);options.rows=chooseBoardRows(host!.surfaces[0].width,host!.surfaces[0].height,true);const display=canvasPresentation(rect.width,rect.height,ratio,host!.surfaces[0]);Object.assign(canvas.style,{width:`${display.width}px`,height:`${display.height}px`,left:`${display.left}px`,top:`${display.top}px`});};
  const observer=new ResizeObserver(resize);observer.observe(container);window.addEventListener('resize',resize);resize();reset();canvas.focus();
  let last=performance.now(),frame=0;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  function loop(now:number){
   const elapsed=Math.min(100,now-last);last=now;input.tick(now);
   if(!match.result&&you.state.status==='running'){
    clock+=elapsed;you.tick(elapsed);cpu.tick(elapsed);match.tick(elapsed);
    if(actions.length&&signature(cpu.state)!==expected){actions=[];nextDecision=clock;}
    if(actions.length&&clock>=nextAction&&cpu.state.status==='running'){
     const action=actions.shift()!,before=cpu.state;cpu.act(action);
     if(cpu.state===before){actions=[];nextDecision=clock;}
     expected=signature(cpu.state);nextAction=clock+({easy:105,normal:65,hard:30}[level]);
     if(action==='drop'){actions=[];nextDecision=clock+botProfiles[level].delayMs;}
    }
    const result=match.resolve();if(result){sounds.play({kind:result==='WIN'?'win':result==='LOSE'?'lose':'draw'});cpuSounds.play({kind:result==='WIN'?'lose':result==='LOSE'?'win':'draw'});generation++;actions=[];}else if(!actions.length)think();
   }
   const common={bestScore:0,ghost:settings.ghost,mode:'versus' as const,playerCount:2,localVersus:true,reducedMotion:settings.reducedMotion||reduced.matches,time:clock};
   host?.render(()=>({...common,state:you.state,playerId:0,menuIndex:input.menuIndex,menuProgress:input.menuProgress(now),pressure:match.pressures[0],effects:you.effects,attack:you.attack,rotation:you.rotation,drops:you.drops,selectionPending:you.selectionPending,selectedBlockIndex:you.selectedBlockIndex,result:match.result,heading:`YOU · ${levelLabel}`,opponent:{...common,state:cpu.state,playerId:1,menuIndex:0,pressure:match.pressures[1],effects:cpu.effects,attack:cpu.attack,rotation:cpu.rotation,drops:cpu.drops,heading:'CPU'}}));
   const next=`컴퓨터 대전 · ${levelLabel} · ${you.state.board.length}행 · ${match.result??(you.state.status==='paused'?'일시정지':'플레이 중')}${you.selectionPending?' · 최악의 블록 선택':''}${you.state.active.garbage?' · CPU가 보낸 공격 블록':''}${match.pressures[0].remainingMs!==null?` · 강제 착지 ${Math.ceil(match.pressures[0].remainingMs!/1000)}초`:''}`;
   if(statusText!==next)statusText=next;
   frame=requestAnimationFrame(loop);
  }
  frame=requestAnimationFrame(loop);
  return ()=>{generation++;cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('resize',resize);client?.dispose();sounds.stop();cpuSounds.stop();host?.dispose();};
 });
</script>
<svelte:window onblur={()=>input.blur()} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)input.blur();}} />
<div class="canvas-game" bind:this={container}>
 <canvas bind:this={canvas} tabindex="0" aria-label={statusText} aria-describedby="versus-status" onpointerdown={pointerdown} onpointermove={(event)=>{canvas.style.cursor=target(event)?'pointer':'default';}}>Canvas가 필요합니다.</canvas>
 <InputController send={controls} {settings} />
 <span id="versus-status" class="sr-only" role="status">{statusText}</span>
</div>
