<script lang="ts">
 import PixelText from './PixelText.svelte';
 import { onMount } from 'svelte';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import type { ControllerButton } from '#lib/services/controller-input.js';
 import { controls, keyboardChord, keyLabel, padLabel, padTokens } from '#lib/services/control-bindings.js';
 let { settings }:{settings:Settings}=$props();
 let device=$state<'keyboard'|'gamepad'>('keyboard');
 let waiting=$state<ControllerButton|null>(null);
 let connected=$state(false);
 let armed=false;
 let candidate:string[]=[];
 function capture(id:ControllerButton){waiting=id;armed=false;candidate=[];}
 function cancel(){waiting=null;candidate=[];}
 onMount(()=>{
  function key(event:KeyboardEvent){
   if(!waiting)return;
   event.preventDefault();event.stopImmediatePropagation();
   if(event.code==='Escape'){cancel();return;}
   if(device!=='keyboard'||event.repeat)return;
   const chord=keyboardChord(event);if(!chord)return;
   settings.bindKey(waiting,chord);settings.save();cancel();
  }
  window.addEventListener('keydown',key,true);
  let frame=0;
  function poll(){
   let pad:Gamepad|undefined;
   try{pad=navigator.getGamepads?.().find((pad):pad is Gamepad=>Boolean(pad?.connected));}catch{/* Keyboard remains available. */}
   connected=Boolean(pad);
   if(waiting&&device==='gamepad'){
    const tokens=pad?padTokens(pad):[];
    if(!pad){armed=false;candidate=[];}
    else if(!armed){if(!tokens.length)armed=true;}
    else if(tokens.length){if(tokens.length>=candidate.length)candidate=tokens;}
    else if(candidate.length){settings.bindPad(waiting,candidate);settings.save();cancel();}
   }
   frame=requestAnimationFrame(poll);
  }
  frame=requestAnimationFrame(poll);
  return ()=>{window.removeEventListener('keydown',key,true);cancelAnimationFrame(frame);};
 });
</script>
<div class="binding-devices" role="group" aria-label="입력 장치">
 <button class:selected={device==='keyboard'} aria-pressed={device==='keyboard'} onclick={()=>{cancel();device='keyboard';}}><PixelText text="키보드" /></button>
 <button class:selected={device==='gamepad'} aria-pressed={device==='gamepad'} onclick={()=>{cancel();device='gamepad';}}><PixelText text="게임패드" /></button>
</div>
<div class="binding-status" role="status"><PixelText text={waiting?`입력 대기 · ${device==='gamepad'?'버튼을 누른 뒤 놓으세요':'Esc 취소'}`:device==='gamepad'?(connected?'연결됨':'게임패드 버튼을 눌러 연결'):''} /></div>
<div class="binding-list">
 {#each controls as control}<div class="binding-row"><span><PixelText text={control.label} /></span><button class:waiting={waiting===control.id} aria-label={`${control.label} ${device==='keyboard'?'키보드':'게임패드'} 변경`} onclick={()=>capture(control.id)}><PixelText text={waiting===control.id?'입력…':device==='keyboard'?keyLabel(settings.keyboard[control.id]):padLabel(settings.gamepad[control.id])} /></button></div>{/each}
</div>
<div class="binding-footer">{#if waiting}<button class="secondary" onclick={cancel}><PixelText text="취소" /></button>{/if}<button class="secondary" onclick={()=>{cancel();settings.resetBindings();settings.save();}}><PixelText text="기본값 복원" /></button></div>

<style>
 .binding-devices { display:flex; gap:12px; }
 .binding-devices button { border:1px solid #775c80; background:#30233d; color:#cdb8d6; border-radius:2px; padding:12px 20px; font-size:18px; }
 .binding-devices button.selected { background:#ffe2a4; color:#493047; }
 .binding-status { min-height:32px; padding-top:10px; font-size:16px; color:#ffe2a4; }
 .binding-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:0 32px; }
 .binding-row { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:68px; border-bottom:1px solid #ffffff12; font-size:18px; }
 .binding-row button { padding:10px 14px; min-width:96px; max-width:65%; border:1px solid #775c80; background:#30233d; color:#fff0d4; border-radius:2px; font-size:17px; overflow-wrap:anywhere; }
 .binding-row button.waiting { border-color:#ffe2a4; color:#ffe2a4; }
 .binding-footer { display:flex; justify-content:flex-end; gap:12px; margin-top:20px; }
 @media(max-width:800px) { .binding-list { grid-template-columns:1fr; } }
 @media(max-height:500px) and (min-width:650px) { .binding-row { min-height:52px; font-size:16px; }.binding-status { min-height:22px; font-size:14px; }.binding-devices button { padding:7px 14px; }.binding-footer { margin-top:10px; } }
</style>
