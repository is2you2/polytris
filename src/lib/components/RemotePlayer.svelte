<script lang="ts">
 import { onMount } from 'svelte';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { createLanRoom } from '#lib/services/lan-room.svelte.js';
 import { createRemoteClient } from '#lib/services/remote-client.js';
 import type { ControllerMessage } from '#lib/services/controller-input.js';
 import InputController from './InputController.svelte';
 import PixelText from './PixelText.svelte';
 import GameChat from './GameChat.svelte';
 import LanChat from './LanChat.svelte';
 let {roomId,settings,onleave}:{roomId:string;settings:Settings;onleave:()=>void}=$props();
 const room=createLanRoom();let client:ReturnType<typeof createRemoteClient>|undefined;
 let video:HTMLVideoElement,root:HTMLDivElement,chat:GameChat;let chatOpen=$state(false);
 let status=$state<'idle'|'connecting'|'connected'|'disconnected'>('idle'),error=$state(''),needsAudio=$state(false),showChat=$state(false),frameReady=$state(false);
 const playing=$derived(Boolean(room.room?.match&&status==='connected'&&frameReady));
 $effect(()=>{if(video)video.volume=settings.soundVolume;});
 async function enableAudio(){if(!video)return;try{video.muted=false;await video.play();needsAudio=false;}catch{video.muted=true;needsAudio=true;void video.play().catch(()=>{});}}
 async function join(){
  client?.dispose();room.leave();status='connecting';error='';frameReady=false;needsAudio=false;
  // Prime playback in the gesture; later autoplay is allowed to fall back to muted video.
  if(video){video.muted=false;void video.play().catch(()=>{});}
  client=createRemoteClient(room,stream=>{if(!video)return;video.srcObject=stream;void video.play().catch(()=>{video.muted=true;needsAudio=true;void video.play().catch(()=>{});});},state=>{status=state;});
  try{await room.join(roomId);resize();}catch(reason){error=reason instanceof Error?reason.message:'방에 접속하지 못했습니다';status='disconnected';client?.dispose();}
 }
 function resize(){const r=root.getBoundingClientRect();client?.viewport(r.width,r.height);}
 function input(message:ControllerMessage){if(playing&&!showChat&&!chatOpen)client?.send(message);else if(message.type==='releaseAll'||message.type==='release')client?.send(message);}
 function release(){client?.send({type:'releaseAll'});}
 function pointer(event:PointerEvent){
  if(!playing||showChat||chatOpen||!video.videoWidth)return;
  const rect=video.getBoundingClientRect(),scale=Math.min(rect.width/video.videoWidth,rect.height/video.videoHeight),width=video.videoWidth*scale,height=video.videoHeight*scale;
  const x=(event.clientX-rect.x-(rect.width-width)/2)/width,y=(event.clientY-rect.y-(rect.height-height)/2)/height;
  if(x>=0&&x<=1&&y>=0&&y<=1)client?.pointer(x,y);
 }
 function loaded(){frameReady=true;client?.ready();}
 function leave(){release();client?.dispose();room.leave();onleave();}
 onMount(()=>{const observer=new ResizeObserver(resize);observer.observe(root);return ()=>{observer.disconnect();client?.dispose();room.leave();if(video)video.srcObject=null;};});
</script>
<svelte:window onblur={release} onpointerdown={()=>{if(needsAudio)void enableAudio();}} onkeydown={()=>{if(needsAudio)void enableAudio();}} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)release();}} />
<div class="remote-player" bind:this={root}>
 <video bind:this={video} autoplay playsinline onloadeddata={loaded} onpointerdown={pointer} aria-label={`P${room.playerId+1} 리모트 게임 화면`}></video>
 {#if playing&&!showChat}<InputController {settings} send={input} onchat={()=>chat?.open()} />{/if}
 <GameChat {room} bind:this={chat} active={playing&&!showChat} onchange={opened=>{chatOpen=opened;release();}} />
 {#if playing}<button class="chat-toggle" onclick={()=>{release();showChat=!showChat;}}>방</button>{/if}
 {#if needsAudio}<button class="audio-enable" onclick={enableAudio}>소리 켜기</button>{/if}
 {#if !playing||showChat}<section class="connection-panel" aria-label="리모트 플레이 연결">
 <h1><PixelText text="POLYTRIS" /></h1><p role="status">{status==='idle'?'친구의 게임에 참가':status==='connecting'?'호스트 연결 중':status==='disconnected'?'연결이 끊어졌습니다':`P${room.playerId+1} · 호스트 시작 대기`}</p>
 {#if status==='idle'||status==='disconnected'}<button class="start-button" onclick={join}>{status==='idle'?'참가':'다시 연결'}</button>{/if}
 {#if error||room.error}<p role="alert">{error||room.error}</p>{/if}
 {#if room.connected}<LanChat {room} onfocus={release} />{/if}
 <div class="actions">{#if playing}<button class="secondary" onclick={()=>showChat=false}>게임으로</button>{/if}<button class="secondary" onclick={leave}>나가기</button></div>
 </section>{/if}
</div>
<style>
 .remote-player { width:100%;height:100%;position:relative;overflow:hidden;background:#100d1c; }video { width:100%;height:100%;object-fit:contain;image-rendering:pixelated;display:block; }.connection-panel { position:absolute;inset:0;z-index:5;background:#21182fe8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:24px;overflow:auto; }.connection-panel :global(.chat) { max-width:560px; }h1 { color:#ffe66d;font-size:clamp(32px,8vw,64px);margin:0; }p { font-size:20px;margin:0;text-align:center; }.start-button { width:min(320px,100%); }.actions { display:flex;gap:12px; }.chat-toggle,.audio-enable { position:absolute;z-index:4;right:12px;top:12px;background:#30213fcc;border:1px solid #93729d;color:#ffe2a4;padding:8px 16px;font-size:18px; }.audio-enable { left:12px;right:auto; }
</style>
