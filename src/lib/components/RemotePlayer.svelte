<script lang="ts">
 import { tr } from '#lib/services/i18n.js';
 import { menuKey,editingMenuTarget,confirmMenu } from '#lib/services/menu-keyboard.js';
 import { onMount } from 'svelte';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { createLanRoom } from '#lib/services/lan-room.svelte.js';
 import { presentCanvas } from '#lib/services/canvas-resolution.js';
 import { remoteResolution } from '#lib/services/remote-media.js';
 import { createRemoteDisplay } from '#lib/services/remote-display.js';
 import { createRemoteClient } from '#lib/services/remote-client.js';
 import type { ControllerMessage } from '#lib/services/controller-input.js';
 import TutorialDialog from './TutorialDialog.svelte';
 import type { TutorialHistory } from '#lib/services/tutorial-history.js';
 import InputController from './InputController.svelte';
 import PixelText from './PixelText.svelte';
 import GameChat from './GameChat.svelte';
 import LanChat from './LanChat.svelte';
 let {roomId,settings,onleave,tutorials}:{roomId:string;settings:Settings;onleave:()=>void;tutorials:TutorialHistory}=$props();
 const room=createLanRoom();let client:ReturnType<typeof createRemoteClient>|undefined;
 let canvas:HTMLCanvasElement,audio=$state<HTMLAudioElement>(null!),root:HTMLDivElement,chat:GameChat;let display:ReturnType<typeof createRemoteDisplay>|undefined,audioTrack:MediaStreamTrack|undefined;let chatOpen=$state(false);
 let status=$state<'idle'|'connecting'|'connected'|'disconnected'>('idle'),error=$state(''),needsAudio=$state(false),showChat=$state(false),frameReady=$state(false);
 let tutorialRevision=$state(0);
 const tutorialMode=$derived.by(()=>{tutorialRevision;const mode=room.room?.mode;return mode&&!tutorials.has(mode)?mode:null;});
 function completeTutorial(){if(tutorialMode)tutorials.complete(tutorialMode);tutorialRevision++;if(frameReady)client?.ready();}
 const playing=$derived(Boolean(room.room?.match&&status==='connected'&&frameReady));
 $effect(()=>{if(audio)audio.volume=settings.soundVolume;});
 async function enableAudio(){if(!audio)return;try{await audio.play();needsAudio=false;}catch{needsAudio=true;}}
 function viewport(){const r=root.getBoundingClientRect();return {pixelRatio:Math.max(.25,Math.min(8,window.devicePixelRatio||1)),width:Math.max(160,Math.min(7680,Math.round(r.width))),height:Math.max(160,Math.min(7680,Math.round(r.height)))};}
 async function join(){
  client?.dispose();display?.clear();audio.pause();audio.srcObject=null;audioTrack=undefined;room.leave();status='connecting';error='';frameReady=false;needsAudio=false;
  client=createRemoteClient(room,stream=>{
   const videoTrack=stream.getVideoTracks()[0];if(videoTrack)display?.attach(videoTrack);
   const sound=stream.getAudioTracks()[0];if(sound&&sound!==audioTrack){audioTrack=sound;audio.srcObject=new MediaStream([sound]);void enableAudio();}
  },state=>{status=state;});
  const size=viewport();resize();
  try{await room.join(roomId,size);resize();}catch(reason){error=reason instanceof Error?reason.message:tr("방에 접속하지 못했습니다");status='disconnected';client?.dispose();}
 }
 function resize(){if(!root)return;const size=viewport(),raster=remoteResolution(size.width,size.height,size.pixelRatio);if(display)display.resize(raster.width,raster.height);else{if(canvas.width!==raster.width)canvas.width=raster.width;if(canvas.height!==raster.height)canvas.height=raster.height;}const ctx=canvas.getContext('2d');if(ctx)ctx.imageSmoothingEnabled=false;presentCanvas(canvas,root.getBoundingClientRect(),window.devicePixelRatio,raster);client?.viewport(size.width,size.height,size.pixelRatio);}
 function input(message:ControllerMessage){if(playing&&!tutorialMode&&!showChat&&!chatOpen)client?.send(message);else if(message.type==='releaseAll'||message.type==='release')client?.send(message);}
 function release(){client?.send({type:'releaseAll'});}
 function pointer(event:PointerEvent){
  if(!playing||tutorialMode||showChat||chatOpen||!frameReady)return;
  const rect=canvas.getBoundingClientRect(),scale=Math.min(rect.width/canvas.width,rect.height/canvas.height),width=canvas.width*scale,height=canvas.height*scale;
  const x=(event.clientX-rect.x-(rect.width-width)/2)/width,y=(event.clientY-rect.y-(rect.height-height)/2)/height;
  if(x>=0&&x<=1&&y>=0&&y<=1)client?.pointer(x,y);
 }
 function loaded(){frameReady=true;if(!tutorialMode)client?.ready();}
 function leave(){release();client?.dispose();room.leave();onleave();}
 onMount(()=>{
  function lobbyKey(event:KeyboardEvent){
   if(tutorialMode||playing&&!showChat)return;
   const action=menuKey(event,editingMenuTarget(event.target));if(!action)return;
   event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;
   if(action==='back')leave();else confirmMenu(root.querySelector('.connection-panel'),playing?'.actions button':'.start-button');
  }
  window.addEventListener('keydown',lobbyKey,true);
  display=createRemoteDisplay(canvas,loaded,message=>{error=message;status='disconnected';});const observer=new ResizeObserver(resize);observer.observe(root);window.addEventListener('resize',resize);return ()=>{window.removeEventListener('keydown',lobbyKey,true);observer.disconnect();window.removeEventListener('resize',resize);display?.dispose();client?.dispose();room.leave();audio.pause();audio.srcObject=null;};});
</script>
<svelte:window onblur={release} onclick={()=>{if(needsAudio)void enableAudio();}} onkeydown={()=>{if(needsAudio)void enableAudio();}} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)release();}} />
<div class="remote-player" bind:this={root}>
 {#if tutorialMode}<TutorialDialog mode={tutorialMode} {settings} oncomplete={completeTutorial} />{/if}
 <canvas bind:this={canvas} onpointerdown={pointer} aria-label={tr("P{0} 리모트 게임 화면",[room.playerId+1])}></canvas>
 <audio bind:this={audio} aria-hidden="true"></audio>
 {#if playing&&!tutorialMode&&!showChat}<InputController {settings} send={input} onchat={()=>chat?.open()} />{/if}
 <GameChat {room} bind:this={chat} active={playing&&!tutorialMode&&!showChat} onchange={opened=>{chatOpen=opened;release();}} />
 {#if playing}<button class="chat-toggle" onclick={()=>{release();showChat=!showChat;}}>{tr("방")}</button>{/if}
 {#if needsAudio}<button class="audio-enable" onclick={enableAudio}>{tr("소리 켜기")}</button>{/if}
 {#if !playing||showChat}<section class="connection-panel" class:connected={room.connected} aria-label={tr("리모트 플레이 연결")}>
 <header class="connection-heading"><h1><PixelText text="POLYTRIS" /></h1><p role="status">{status==='idle'?tr("친구의 게임에 참가"):status==='connecting'?tr("호스트 연결 중"):status==='disconnected'?tr("연결이 끊어졌습니다"):tr("P{0} · 호스트 시작 대기",[room.playerId+1])}</p>
 {#if error||room.error}<p role="alert">{tr(error||room.error)}</p>{/if}
 </header>
 {#if status==='idle'||status==='disconnected'}<button class="start-button" onclick={join}>{status==='idle'?tr("참가"):tr("다시 연결")}</button>{/if}

 {#if room.connected}<LanChat {room} onfocus={release} />{/if}
 <div class="actions">{#if playing}<button class="secondary" data-menu-back onclick={()=>showChat=false}>{tr("게임으로")}</button>{/if}<button class="secondary" data-menu-back={!playing?true:undefined} onclick={leave}>{tr("나가기")}</button></div>
 </section>{/if}
</div>
<style>
 .remote-player { width:100%;height:100%;position:relative;overflow:hidden;background:#100d1c; }canvas { position:absolute;width:100%;height:100%;object-fit:contain;image-rendering:pixelated;display:block;touch-action:none; }.connection-panel { position:absolute;inset:0;z-index:5;background:#21182fe8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:24px;overflow:auto; }.connection-panel :global(.chat) { max-width:560px; }h1 { color:#ffe66d;font-size:clamp(32px,8vw,64px);margin:0; }p { font-size:20px;margin:0;text-align:center; }.start-button { width:min(320px,100%); }.actions { display:flex;gap:12px; }.chat-toggle,.audio-enable { position:absolute;z-index:4;right:12px;top:12px;background:#30213fcc;border:1px solid #93729d;color:#ffe2a4;padding:8px 16px;font-size:18px; }.audio-enable { left:12px;right:auto; }
 .connection-heading{display:flex;flex-direction:column;align-items:center;gap:16px;flex-shrink:0;text-align:center;max-width:100%}
 .connection-panel.connected{justify-content:flex-start}
 .connection-panel.connected :global(.chat){display:flex;flex-direction:column;flex:1 1 240px;min-height:220px;max-width:720px}
 .connection-panel.connected :global(.messages){flex:1;min-height:110px;height:0}
 .connection-panel>.actions,.connection-panel>.start-button{flex-shrink:0}
 @media(max-width:650px){.connection-panel{padding:16px;gap:14px}.connection-heading{gap:10px}.connection-panel.connected :global(.chat){min-height:280px}.connection-panel.connected :global(.messages){min-height:160px}}
 @media(min-width:650px) and (max-height:550px) and (orientation:landscape){
  .connection-panel.connected{display:grid;grid-template-columns:minmax(180px,.7fr) minmax(0,1.3fr);grid-template-rows:minmax(0,1fr) auto;gap:14px;padding:16px;align-items:stretch}
  .connected .connection-heading{grid-column:1;grid-row:1;align-self:center;min-height:0;max-height:100%;overflow:auto}.connected .connection-heading h1{font-size:32px}.connected .connection-heading p{font-size:18px}
  .connection-panel.connected :global(.chat){grid-column:2;grid-row:1 / span 2;min-height:0;height:100%;max-width:none}
  .connection-panel.connected :global(.messages){min-height:60px}.connection-panel.connected>.actions{grid-column:1;grid-row:2;justify-content:center;flex-wrap:wrap}.connected .actions button{font-size:18px;padding:10px 16px}
 }

</style>
