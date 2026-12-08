<script lang="ts">
 import {tr} from '#lib/services/i18n.js';
 import PixelText from './PixelText.svelte';
 import {onMount} from 'svelte';
 import type {Settings} from '#lib/services/settings.svelte.js';
 import type {ControllerButton} from '#lib/services/controller-input.js';
 import {controls,keyboardChord,keyLabel} from '#lib/services/control-bindings.js';
 let {settings}:{settings:Settings}=$props();
 let waiting=$state<ControllerButton|null>(null),conflict=$state(false);
 function cancel(){waiting=null;conflict=false;}
 onMount(()=>{
  const key=(event:KeyboardEvent)=>{if(!waiting)return;event.preventDefault();event.stopImmediatePropagation();if(event.code==='Escape'){cancel();return;}if(event.repeat||event.isComposing)return;const chord=keyboardChord(event);if(!chord)return;
   if(!settings.bindKey(waiting,chord,1)){conflict=true;return;}settings.save();cancel();};
  window.addEventListener('keydown',key,true);return()=>window.removeEventListener('keydown',key,true);
 });
</script>
<div class="keyboard-two" data-menu-input-capture={waiting?true:undefined}>
 <h2><PixelText text={tr("키보드 2")}/></h2>
 <div class="binding-status" role="status"><PixelText text={conflict?tr("키보드 1에서 사용 중인 키입니다."):waiting?tr("입력 대기 · {0}",[tr("Esc 취소")]):''}/></div>
 <div class="binding-list">{#each controls as control}<div class="binding-row"><span><PixelText text={tr(control.label)}/></span><button class:waiting={waiting===control.id} aria-label={tr("{0} {1} 변경",[tr(control.label),tr("키보드 2")])} onclick={()=>{waiting=control.id;conflict=false;}}><PixelText text={waiting===control.id?tr("입력…"):keyLabel(settings.keyboards[1][control.id])}/></button></div>{/each}</div>
 <div class="binding-footer">{#if waiting}<button class="secondary" onclick={cancel}><PixelText text={tr("취소")}/></button>{/if}<button class="secondary" onclick={()=>{cancel();settings.resetKeyboard2();settings.save();}}><PixelText text={tr("기본값 복원")}/></button></div>
</div>
<style>
 .binding-status{min-height:32px;font-size:16px;color:#ffe2a4}.binding-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 32px}.binding-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:68px;border-bottom:1px solid #ffffff12;font-size:18px}.binding-row button{padding:10px 14px;min-width:96px;border:1px solid #775c80;background:#30233d;color:#fff0d4;font-size:17px}.binding-row button.waiting{border-color:#ffe2a4;color:#ffe2a4}.binding-footer{display:flex;justify-content:flex-end;gap:12px;margin-top:20px}@media(max-width:800px){.binding-list{grid-template-columns:1fr}}
</style>
