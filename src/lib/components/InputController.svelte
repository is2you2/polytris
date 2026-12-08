<script lang="ts">
 import { tr } from '#lib/services/i18n.js';
 import { onMount,untrack } from 'svelte';
 import { type ControllerButton, type ControllerMessage } from '#lib/services/controller-input.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { createTouchClickGuard } from '#lib/services/touch-click.js';
 import { createTouchDpad } from '#lib/services/touch-dpad.js';
 import { createLocalInput } from '#lib/services/local-input.js';
 let { send=()=>{}, sendPlayer, settings, playerCount=1, touchPlayer=0, onchat, onpadjoin, onpaddisconnect }: { send?:(message:ControllerMessage)=>void;sendPlayer?:(player:number,message:ControllerMessage)=>void;settings:Settings;playerCount?:number;touchPlayer?:number;onchat?:()=>void;onpadjoin?:(index:number)=>void;onpaddisconnect?:(index:number)=>void } = $props();
 let touch=$state(false),pressed=$state(new Set<ControllerButton>());
 let root:HTMLDivElement;
 const clicks=createTouchClickGuard();
 function capture(element:HTMLElement,id:number){try{element.setPointerCapture(id);}catch{/* Window pointer-up still releases touches on older WebKit. */}}
 function releaseCapture(element:HTMLElement,id:number){try{if(element.hasPointerCapture(id))element.releasePointerCapture(id);}catch{/* A cancelled WebKit pointer may no longer exist. */}}
 const armedPads=new Set<number>();
 const captures=new Map<number,HTMLElement>();
 const input=createLocalInput(()=>({keyboards:settings.keyboards,players:settings.players}),(player,message)=>{
  pressed=input.buttons(touchPlayer);
  if(sendPlayer)sendPlayer(player,message);else if(player===0)send(message);
 },()=>playerCount);
 const touchButtons=new Map<number,ControllerButton>();
 const dpadCaptures=new Map<number,HTMLElement>();
 const dpad=createTouchDpad({press:(source,direction)=>input.press(touchPlayer,source,direction),release:source=>input.release(source)});
 function dpadMove(event:PointerEvent){
  const element=dpadCaptures.get(event.pointerId);if(!element)return;
  const rect=element.getBoundingClientRect();dpad.update(event.pointerId,event.clientX-rect.x,event.clientY-rect.y,rect.width,rect.height);
 }
 $effect(()=>{if(settings.inputSuspended)untrack(releaseAll);});
 function dpadDown(event:PointerEvent){
  if(settings.inputSuspended)return;
  event.preventDefault();const element=event.currentTarget as HTMLElement;input.sync();dpadCaptures.set(event.pointerId,element);capture(element,event.pointerId);dpadMove(event);
 }
 function dpadUp(event:PointerEvent){dpadCaptures.delete(event.pointerId);dpad.release(event.pointerId);}

 const directions: {button:ControllerButton; icon:string; label:string}[]=[
  {button:'up',icon:'▲',label:tr("위")}, {button:'left',icon:'◀',label:tr("왼쪽")},
  {button:'right',icon:'▶',label:tr("오른쪽")}, {button:'down',icon:'▼',label:tr("아래")}
 ];
 function releaseAll(){
  armedPads.clear();
  for(const [id,element] of captures)releaseCapture(element,id);
  for(const [id,element] of dpadCaptures)releaseCapture(element,id);
  dpadCaptures.clear();dpad.releaseAll();captures.clear();touchButtons.clear();input.releaseAll();pressed=new Set();
 }
 function pointerdown(event:PointerEvent,button:ControllerButton){
  if(settings.inputSuspended)return;
  event.preventDefault();const element=event.currentTarget as HTMLElement;
  clicks.pointer(button,performance.now());input.sync();captures.set(event.pointerId,element);touchButtons.set(event.pointerId,button);capture(element,event.pointerId);input.press(touchPlayer,`touch-${event.pointerId}`,button);
 }
 function pointermove(event:PointerEvent){
  if(!captures.has(event.pointerId))return;
  const element=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-control]');
  const button=element&&root.contains(element)?element.dataset.control as ControllerButton:undefined;
  if(touchButtons.get(event.pointerId)===button)return;
  input.release(`touch-${event.pointerId}`);touchButtons.delete(event.pointerId);
  if(button){touchButtons.set(event.pointerId,button);input.press(touchPlayer,`touch-${event.pointerId}`,button);}
 }
 function pointerup(event:PointerEvent){const button=touchButtons.get(event.pointerId);if(button)clicks.pointer(button,performance.now());captures.delete(event.pointerId);touchButtons.delete(event.pointerId);input.release(`touch-${event.pointerId}`);}
 function activate(event:MouseEvent,button:ControllerButton){if(settings.inputSuspended)return;if(!clicks.allow(button,event.detail,performance.now()))return;input.sync();input.press(touchPlayer,'accessible',button);input.release('accessible');}
 onMount(()=>{
  const media=window.matchMedia('(pointer: coarse)');
  const update=()=>{const next=media.matches||navigator.maxTouchPoints>0;if(touch!==next)releaseAll();touch=next;};
  update();media.addEventListener('change',update);window.addEventListener('orientationchange',releaseAll);
  let frame=0;const connectedPads=new Set<number>(),joiningPads=new Set<number>();
  function poll(){if(settings.inputSuspended){frame=requestAnimationFrame(poll);return;}let pads:readonly (Gamepad|null)[]=[];try{pads=navigator.getGamepads?.()??[];}catch{/* Other inputs remain available. */}const usable=pads.map(pad=>{if(!pad)return null;if(!armedPads.has(pad.index)&&!pad.buttons.some(b=>b.pressed)&&!pad.axes.some(a=>Math.abs(a)>.35))armedPads.add(pad.index);return armedPads.has(pad.index)?pad:null;});for(const pad of usable)if(pad?.connected){connectedPads.add(pad.index);if(pad.buttons[9]?.pressed&&!joiningPads.has(pad.index)){joiningPads.add(pad.index);onpadjoin?.(pad.index);}if(!pad.buttons[9]?.pressed)joiningPads.delete(pad.index);}
   for(const index of [...connectedPads])if(!pads.some(p=>p?.connected&&p.index===index)){connectedPads.delete(index);joiningPads.delete(index);armedPads.delete(index);onpaddisconnect?.(index);}
   input.poll(usable);frame=requestAnimationFrame(poll);}
  frame=requestAnimationFrame(poll);
  return ()=>{cancelAnimationFrame(frame);media.removeEventListener('change',update);window.removeEventListener('orientationchange',releaseAll);releaseAll();};
 });
</script>
<svelte:window onkeydown={(event)=>{if(settings.inputSuspended)return;if(event.target instanceof HTMLElement&&event.target.closest('input,textarea,select,[contenteditable]'))return;input.keydown(event);}}  onkeyup={(event)=>input.keyup(event)} onblur={releaseAll} onpointerup={(event)=>{pointerup(event);dpadUp(event);}} onpointercancel={(event)=>{pointerup(event);dpadUp(event);}} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)releaseAll();}} />
<div class="input-controller" bind:this={root}>
 {#if touch}
 <div class="touch-pad" oncontextmenu={event=>event.preventDefault()} role="group" aria-label={tr("가상 게임 컨트롤러")}>
  <div class="directions" role="group" aria-label={tr("방향키")}>
   {#each directions as control}<button class="direction {control.button}" class:pressed={pressed.has(control.button)} data-control={control.button} aria-label={control.label} onpointerdown={(event)=>pointerdown(event,control.button)} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onlostpointercapture={pointerup} onclick={(event)=>activate(event,control.button)}>{control.icon}</button>{/each}
   <button type="button" class="round-pad" class:engaged={['up','down','left','right'].some(direction=>pressed.has(direction as ControllerButton))} aria-hidden="true" tabindex="-1" onpointerdown={dpadDown} onpointermove={dpadMove} onpointerup={dpadUp} onpointercancel={dpadUp} onlostpointercapture={dpadUp}></button>
  </div>
  <button class="start" class:pressed={pressed.has('start')} data-control="start" aria-label="START" onpointerdown={(event)=>pointerdown(event,'start')} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onlostpointercapture={pointerup} onclick={(event)=>activate(event,'start')}>START</button>
  {#if onchat}<button class="chat" aria-label={tr("채팅")} onclick={()=>{releaseAll();onchat?.();}}>{tr("채팅")}</button>{/if}
  <div class="actions" role="group" aria-label={tr("액션 버튼")}>{#each ['a','b','c'] as button}<button class="action {button}" class:pressed={pressed.has(button as ControllerButton)} data-control={button} aria-label={button.toUpperCase()} onpointerdown={(event)=>pointerdown(event,button as ControllerButton)} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onlostpointercapture={pointerup} onclick={(event)=>activate(event,button as ControllerButton)}>{button.toUpperCase()}</button>{/each}</div>
 </div>
 {/if}
</div>
<style>
 .input-controller{position:absolute;inset:0;z-index:2;pointer-events:none;container-type:size;--unit:clamp(40px,12.5cqmin,54px);--diameter:calc(var(--unit)*.92);--inset:12px;--bottom:max(32px,env(safe-area-inset-bottom));}
 .touch-pad{position:absolute;inset:0;pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;}
 button{pointer-events:auto;touch-action:none;color:rgba(225,238,255,.65);font:600 17px system-ui;border:1px solid rgba(182,207,232,.22);background:rgba(55,80,108,.28);-webkit-tap-highlight-color:transparent;padding:0;}
 button:focus-visible{outline:2px solid #b8ef80;outline-offset:3px;}
 button.pressed{background:rgba(131,166,203,.7);color:#fff;border-color:rgba(229,244,255,.75);}
 .directions{position:absolute;left:max(var(--inset),env(safe-area-inset-left));bottom:var(--bottom);display:grid;grid-template-columns:repeat(3,var(--unit));grid-template-rows:repeat(3,var(--unit));gap:2px;}
 .direction{border:0;border-radius:0;background:transparent;box-shadow:none}.direction.pressed{background:transparent;color:#fff;text-shadow:0 0 6px rgba(229,244,255,.6)}.up{grid-area:1/2;}.left{grid-area:2/1;}.right{grid-area:2/3;}.down{grid-area:3/2;}
 .round-pad{position:absolute;inset:0;width:100%;height:100%;border-radius:50%;z-index:1;background:rgba(55,80,108,.1);border:2px solid rgba(182,207,232,.28);box-shadow:inset 0 0 0 6px rgba(55,80,108,.08)}
 .round-pad.engaged{border-color:rgba(229,244,255,.55)}
 .actions{position:absolute;right:max(var(--inset),env(safe-area-inset-right));bottom:calc(var(--bottom) + var(--unit) + 2px);display:flex;gap:clamp(8px,2cqmin,12px);align-items:center;}
 .action{width:var(--diameter);height:var(--diameter);border-radius:50%;font-size:20px;color:rgba(231,248,217,.7);background:rgba(184,239,128,.28);border-color:rgba(202,239,166,.3);}
 .action.b{background:rgba(156,188,236,.28);color:rgba(220,236,255,.7);}.action.c{background:rgba(179,154,229,.28);color:rgba(240,227,255,.7);}
 .action.pressed{background:rgba(184,239,128,.75);color:#16260f;}.action.b.pressed{background:rgba(156,188,236,.75);}.action.c.pressed{background:rgba(179,154,229,.75);}
 .chat{position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);width:76px;height:32px;border-radius:5px;font-size:14px;}
 .start{position:absolute;left:50%;transform:translateX(-50%);top:max(12px,env(safe-area-inset-top));width:92px;height:32px;border-radius:16px;font-size:11px;letter-spacing:2px;}
 @container (aspect-ratio > 1){
  .touch-pad{--inset:clamp(24px,4cqw,48px);}
  .directions{top:64%;bottom:auto;transform:translateY(-50%);}
  .actions{top:64%;bottom:auto;transform:translateY(-50%);}
 }
</style>
