<script lang="ts">
 import { tr } from '#lib/services/i18n.js';
 import PixelText from './PixelText.svelte';
 import { onMount } from 'svelte';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import type { ControllerButton } from '#lib/services/controller-input.js';
 import { controls, keyboardChord, keyLabel, padLabel, padTokens } from '#lib/services/control-bindings.js';
 let { settings }:{settings:Settings}=$props();
 let player=$state(0);
 let pads=$state<{index:number;id:string}[]>([]);
 const profile=$derived(settings.players[player]);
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
   if(profile.keyboard===null)return;
   settings.bindKey(waiting,chord,profile.keyboard);settings.save();cancel();
  }
  window.addEventListener('keydown',key,true);
  let frame=0;
  function poll(){
   let pad:Gamepad|undefined;
   try{const all=navigator.getGamepads?.()??[];pads=all.flatMap(p=>p?.connected?[{index:p.index,id:p.id}]:[]);pad=all.find((p):p is Gamepad=>Boolean(p?.connected&&p.index===profile.gamepad));}catch{/* Keyboard remains available. */}
   connected=Boolean(pad);
   if(waiting&&device==='gamepad'){
    const tokens=pad?padTokens(pad):[];
    if(!pad){armed=false;candidate=[];}
    else if(!armed){if(!tokens.length)armed=true;}
    else if(tokens.length){if(tokens.length>=candidate.length)candidate=tokens;}
    else if(candidate.length){settings.bindPad(waiting,candidate,player);settings.save();cancel();}
   }
   frame=requestAnimationFrame(poll);
  }
  frame=requestAnimationFrame(poll);
  return ()=>{window.removeEventListener('keydown',key,true);cancelAnimationFrame(frame);};
 });
</script>
<div class="player-tabs" role="group" aria-label={tr("플레이어 입력 설정")}>{#each [0,1,2,3] as id}<button class:selected={player===id} aria-pressed={player===id} onclick={()=>{cancel();player=id;}}><PixelText text={`P${id+1}`} /></button>{/each}</div>
<div class="device-assignment">
 <label><PixelText text={tr("키보드")} /><select aria-label={tr("P{0} 키보드 배정",[player+1])} value={profile.keyboard??''} onchange={(event)=>{cancel();settings.assignKeyboard(player,event.currentTarget.value===''?null:Number(event.currentTarget.value));settings.save();}}><option value="">{tr("사용 안 함")}</option><option value={0}>{tr("키보드 1")}</option><option value={1}>{tr("키보드 2")}</option></select></label>
 <label><PixelText text={tr("게임패드")} /><select aria-label={tr("P{0} 게임패드 배정",[player+1])} value={profile.gamepad??''} onchange={(event)=>{cancel();settings.assignGamepad(player,event.currentTarget.value===''?null:Number(event.currentTarget.value));settings.save();}}><option value="">{tr("사용 안 함")}</option>{#each [...new Set([0,1,2,3,...pads.map(p=>p.index),...(profile.gamepad===null?[]:[profile.gamepad])])].sort((a,b)=>a-b) as index}<option value={index}>{tr("패드")} {index+1}{pads.find(p=>p.index===index)?` · ${pads.find(p=>p.index===index)!.id.slice(0,32)}`:tr(" · 미연결")}</option>{/each}</select></label>
</div>
<div class="binding-devices" role="group" aria-label={tr("입력 장치")}>
 <button class:selected={device==='keyboard'} aria-pressed={device==='keyboard'} onclick={()=>{cancel();device='keyboard';}}><PixelText text={tr("키보드")} /></button>
 <button class:selected={device==='gamepad'} aria-pressed={device==='gamepad'} onclick={()=>{cancel();device='gamepad';}}><PixelText text={tr("게임패드")} /></button>
</div>
<div class="binding-status" role="status"><PixelText text={waiting?tr("입력 대기 · {0}",[device==='gamepad'?tr("버튼을 누른 뒤 놓으세요"):tr("Esc 취소")]):device==='gamepad'?(profile.gamepad===null?tr("패드 선택"):connected?tr("연결됨"):tr("게임패드 버튼을 눌러 연결")):''} /></div>
<div class="binding-list">
 {#each controls as control}<div class="binding-row"><span><PixelText text={tr(control.label)} /></span><button class:waiting={waiting===control.id} disabled={device==='keyboard'?profile.keyboard===null:profile.gamepad===null} aria-label={tr("{0} {1} 변경",[tr(control.label),device==='keyboard'?tr("키보드"):tr("게임패드")])} onclick={()=>capture(control.id)}><PixelText text={waiting===control.id?tr("입력…"):device==='keyboard'?(profile.keyboard===null?'—':keyLabel(settings.keyboards[profile.keyboard][control.id])):padLabel(profile.bindings[control.id])} /></button></div>{/each}
</div>
<div class="binding-footer">{#if waiting}<button class="secondary" onclick={cancel}><PixelText text={tr("취소")} /></button>{/if}<button class="secondary" onclick={()=>{cancel();settings.resetBindings(player);settings.save();}}><PixelText text={tr("기본값 복원")} /></button></div>

<style>
 .player-tabs { display:flex;gap:8px;margin-bottom:12px; }
 .player-tabs button { flex:1;padding:10px;border:2px solid #775c80;background:#30233d;font-size:22px; }
 .player-tabs button.selected { background:#ffe2a4;color:#493047; }
 .device-assignment { display:flex;gap:16px;flex-wrap:wrap;margin-bottom:16px; }
 .device-assignment label { display:flex;align-items:center;gap:10px;font-size:18px; }
 select { max-width:190px;padding:8px;background:#30233d;color:#ffe2a4;border:1px solid #775c80;font:inherit; }
 .binding-row button:disabled { opacity:.4; }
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
