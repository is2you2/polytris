<script lang="ts">
 import { onMount } from 'svelte';
 import { type ControllerButton, type ControllerMessage } from '#lib/services/controller-input.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { controls, keyboardChord, padTokens, activePadControls } from '#lib/services/control-bindings.js';
 let { send, settings }: { send:(message:ControllerMessage)=>void; settings:Settings } = $props();
 let touch=$state(false);
 let pressed=$state(new Set<ControllerButton>());
 let root:HTMLDivElement;
 const sources=new Map<string,ControllerButton>();
 const captures=new Map<number,HTMLElement>();
 const directions: {button:ControllerButton; icon:string; label:string}[]=[
  {button:'up',icon:'▲',label:'위'}, {button:'left',icon:'◀',label:'왼쪽'},
  {button:'right',icon:'▶',label:'오른쪽'}, {button:'down',icon:'▼',label:'아래'}
 ];
 function press(source:string,button:ControllerButton){
  if(sources.has(source))return;
  sources.set(source,button);pressed=new Set(sources.values());send({type:'press',source,button});
 }
 function release(source:string){
  const button=sources.get(source);if(!button)return;
  sources.delete(source);pressed=new Set(sources.values());send({type:'release',source,button});
 }
 function releaseAll(){
  for(const [id,element] of captures)if(element.hasPointerCapture(id))element.releasePointerCapture(id);
  captures.clear();sources.clear();pressed=new Set();send({type:'releaseAll'});
 }
 function pointerdown(event:PointerEvent,button:ControllerButton){
  event.preventDefault();const element=event.currentTarget as HTMLElement;
  captures.set(event.pointerId,element);element.setPointerCapture(event.pointerId);press(`touch-${event.pointerId}`,button);
 }
 function pointermove(event:PointerEvent){
  if(!captures.has(event.pointerId))return;
  const element=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-control]');
  const button=element&&root.contains(element)?element.dataset.control as ControllerButton:undefined;
  const source=`touch-${event.pointerId}`;
  if(sources.get(source)===button)return;
  release(source);if(button)press(source,button);
 }
 function pointerup(event:PointerEvent){captures.delete(event.pointerId);release(`touch-${event.pointerId}`);}
 function activate(event:MouseEvent,button:ControllerButton){
  if(event.detail!==0)return;
  press('accessible',button);release('accessible');
 }
 function keydown(event:KeyboardEvent){
  const chord=keyboardChord(event);
  const button=controls.find(control=>settings.keyboard[control.id]===chord)?.id??(event.code==='Escape'?'start':event.code==='Tab'?(event.shiftKey?'up':'down'):undefined);
  if(!button)return;
  event.preventDefault();if(!event.repeat)press(`key-${event.code}`,button);
 }
 onMount(()=>{
  const media=window.matchMedia('(pointer: coarse)');
  const update=()=>{releaseAll();touch=media.matches||navigator.maxTouchPoints>0;};
  update();media.addEventListener('change',update);window.addEventListener('resize',update);
  let frame=0;
  function poll(){
   let pad:Gamepad|undefined;
   try{pad=navigator.getGamepads?.().find((p):p is Gamepad=>Boolean(p?.connected));}catch{/* Other inputs remain available. */}
   const tokens=pad?padTokens(pad):[];
   const activeControls=activePadControls(settings.gamepad,tokens);
   for(const {id:control} of controls){
    const source=`pad-${control}`;
    const active=activeControls.includes(control);
    if(active)press(source,control);else release(source);
   }
   frame=requestAnimationFrame(poll);
  }
  frame=requestAnimationFrame(poll);
  return ()=>{cancelAnimationFrame(frame);media.removeEventListener('change',update);window.removeEventListener('resize',update);releaseAll();};
 });
</script>
<svelte:window onkeydown={keydown} onkeyup={(event)=>{release(`key-${event.code}`);if(/^(Control|Alt|Shift|Meta)/.test(event.code))for(const source of [...sources.keys()])if(source.startsWith('key-'))release(source);}} onblur={releaseAll} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)releaseAll();}} />
<div class="input-controller" bind:this={root}>
 {#if touch}
 <div class="touch-pad" role="group" aria-label="가상 게임 컨트롤러">
  <div class="directions" role="group" aria-label="방향키">
   {#each directions as control}<button class="direction {control.button}" class:pressed={pressed.has(control.button)} data-control={control.button} aria-label={control.label} onpointerdown={(event)=>pointerdown(event,control.button)} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onlostpointercapture={pointerup} onclick={(event)=>activate(event,control.button)}>{control.icon}</button>{/each}
   <span class="cross-center" aria-hidden="true">✣</span>
  </div>
  <button class="start" class:pressed={pressed.has('start')} data-control="start" aria-label="START" onpointerdown={(event)=>pointerdown(event,'start')} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onlostpointercapture={pointerup} onclick={(event)=>activate(event,'start')}>START</button>
  <div class="actions" role="group" aria-label="액션 버튼">{#each ['a','b','c'] as button}<button class="action {button}" class:pressed={pressed.has(button as ControllerButton)} data-control={button} aria-label={button.toUpperCase()} onpointerdown={(event)=>pointerdown(event,button as ControllerButton)} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={pointerup} onlostpointercapture={pointerup} onclick={(event)=>activate(event,button as ControllerButton)}>{button.toUpperCase()}</button>{/each}</div>
 </div>
 {/if}
</div>
<style>
 .input-controller{position:absolute;inset:0;z-index:2;pointer-events:none;container-type:size;--unit:clamp(40px,12.5cqmin,54px);--diameter:calc(var(--unit)*.92);--inset:12px;--bottom:max(32px,env(safe-area-inset-bottom));}
 .touch-pad{position:absolute;inset:0;pointer-events:none;user-select:none;-webkit-user-select:none;}
 button{pointer-events:auto;touch-action:none;color:rgba(225,238,255,.65);font:600 17px system-ui;border:1px solid rgba(182,207,232,.22);background:rgba(55,80,108,.28);-webkit-tap-highlight-color:transparent;padding:0;}
 button:focus-visible{outline:2px solid #b8ef80;outline-offset:3px;}
 button.pressed{background:rgba(131,166,203,.7);color:#fff;border-color:rgba(229,244,255,.75);}
 .directions{position:absolute;left:max(var(--inset),env(safe-area-inset-left));bottom:var(--bottom);display:grid;grid-template-columns:repeat(3,var(--unit));grid-template-rows:repeat(3,var(--unit));gap:2px;}
 .direction{border-radius:5px;}.up{grid-area:1/2;}.left{grid-area:2/1;}.right{grid-area:2/3;}.down{grid-area:3/2;}
 .cross-center{grid-area:2/2;display:grid;place-items:center;color:rgba(178,203,229,.3);background:rgba(55,80,108,.12);}
 .actions{position:absolute;right:max(var(--inset),env(safe-area-inset-right));bottom:calc(var(--bottom) + var(--unit) + 2px);display:flex;gap:clamp(8px,2cqmin,12px);align-items:center;}
 .action{width:var(--diameter);height:var(--diameter);border-radius:50%;font-size:20px;color:rgba(231,248,217,.7);background:rgba(184,239,128,.28);border-color:rgba(202,239,166,.3);}
 .action.b{background:rgba(156,188,236,.28);color:rgba(220,236,255,.7);}.action.c{background:rgba(179,154,229,.28);color:rgba(240,227,255,.7);}
 .action.pressed{background:rgba(184,239,128,.75);color:#16260f;}.action.b.pressed{background:rgba(156,188,236,.75);}.action.c.pressed{background:rgba(179,154,229,.75);}
 .start{position:absolute;left:50%;transform:translateX(-50%);top:max(12px,env(safe-area-inset-top));width:92px;height:32px;border-radius:16px;font-size:11px;letter-spacing:2px;}
 @container (aspect-ratio > 1){
  .touch-pad{--inset:clamp(24px,4cqw,48px);}
  .directions{top:64%;bottom:auto;transform:translateY(-50%);}
  .actions{top:64%;bottom:auto;transform:translateY(-50%);}
 }
</style>
