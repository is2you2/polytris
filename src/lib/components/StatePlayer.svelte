<script lang="ts">
 import {onMount} from 'svelte';
 import {tr} from '#lib/services/i18n.js';
 import {menuKey,editingMenuTarget,confirmMenu} from '#lib/services/menu-keyboard.js';
 import type {Settings} from '#lib/services/settings.svelte.js';
 import type {TutorialHistory} from '#lib/services/tutorial-history.js';
 import {createLanRoom} from '#lib/services/lan-room.svelte.js';
 import {createStateClient} from '#lib/services/state-client.js';
 import {renderArena,type CanvasView} from '#lib/services/canvas-renderer.js';
 import {canvasResolution,presentCanvas} from '#lib/services/canvas-resolution.js';
 import {hitTest,type ArenaLayout} from '#lib/services/canvas-layout.js';
 import {createGameAudio} from '#lib/services/game-audio.js';
 import type {ControllerMessage} from '#lib/services/controller-input.js';
 import TutorialDialog from './TutorialDialog.svelte';
 import InputController from './InputController.svelte';
 import PixelText from './PixelText.svelte';
 import GameChat from './GameChat.svelte';
 import LanChat from './LanChat.svelte';
 let {roomId,settings,onleave,tutorials}:{roomId:string;settings:Settings;onleave:()=>void;tutorials:TutorialHistory}=$props();
 const room=createLanRoom(),audio=createGameAudio(),sound=audio.player(0);
 let root:HTMLDivElement,canvas:HTMLCanvasElement;let chat=$state<GameChat>();let client:ReturnType<typeof createStateClient>|undefined;
 let view:CanvasView|undefined,layout:ArenaLayout|undefined,receivedAt=0;
 let status=$state<'idle'|'connecting'|'connected'|'disconnected'>('idle'),error=$state(''),frameReady=$state(false),chatOpen=$state(false),showRoom=$state(false),tutorialRevision=$state(0);
 const tutorialMode=$derived.by(()=>{tutorialRevision;const mode=room.room?.mode;return mode&&!tutorials.has(mode)?mode:null;});
 const playing=$derived(Boolean(room.room?.match&&status==='connected'&&frameReady));
 $effect(()=>audio.setVolume(settings.soundVolume));
 function completeTutorial(){if(tutorialMode)tutorials.complete(tutorialMode);tutorialRevision++;if(frameReady)client?.ready();}
 function release(){client?.send({type:'releaseAll'});}
 function openChat(){release();if(!room.openChat())void chat?.open();}
 function input(message:ControllerMessage){if(playing&&!tutorialMode&&!showRoom&&!chatOpen&&!settings.inputSuspended||message.type==='release'||message.type==='releaseAll')client?.send(message);}
 function draw(now=performance.now()){
  if(!view||!canvas)return;const ctx=canvas.getContext('2d');if(!ctx)return;
  const age=Math.min(100,Math.max(0,now-receivedAt)),motion=<T extends {age:number}>(value:T|null|undefined)=>value?{...value,age:value.age+age}:value;
  layout=renderArena(ctx,canvas.width,canvas.height,{...view,ghost:settings.ghost,reducedMotion:settings.reducedMotion,time:(view.time??0)+age,menuProgress:Math.min(1,(view.menuProgress??1)+age/500),endAge:(view.endAge??0)+age,rotation:motion(view.rotation),attack:motion(view.attack),effects:view.effects?.map(effect=>motion(effect)!),drops:view.drops?.map(drop=>motion(drop)!),coopPlayers:view.coopPlayers?.map(player=>({...player,rotation:motion(player.rotation)})),chat:room.managedChat?[]:room.chats.slice(-3).map(message=>({...message,age:Date.now()-Date.parse(message.timestamp)}))});
 }
 function resize(){if(!root||!canvas)return;const rect=root.getBoundingClientRect(),size=canvasResolution(Math.max(1,rect.width),Math.max(1,rect.height),window.devicePixelRatio);if(canvas.width!==size.width)canvas.width=size.width;if(canvas.height!==size.height)canvas.height=size.height;const ctx=canvas.getContext('2d');if(ctx)ctx.imageSmoothingEnabled=false;draw();presentCanvas(canvas,rect,window.devicePixelRatio,size);}
 async function join(){audio.unlock();client?.dispose();room.leave();view=undefined;frameReady=false;status='connecting';error='';
  client=createStateClient(room,next=>{view=next;receivedAt=performance.now();frameReady=true;canvas.setAttribute('aria-label',tr('P{0} · {1}행 · {2}개 배치 · {3}',[room.playerId+1,next.state.board.length,next.state.pieces,next.state.status]));draw();if(!tutorialMode)client?.ready();},cue=>sound.play(cue),next=>{status=next;});
  try{await room.join(roomId);}catch(reason){error=reason instanceof Error?reason.message:tr('방에 접속하지 못했습니다');status='disconnected';client?.dispose();}
 }
 function pointer(event:PointerEvent){audio.unlock();if(!playing||tutorialMode||showRoom||chatOpen||!layout)return;const rect=canvas.getBoundingClientRect(),target=hitTest(layout.targets,(event.clientX-rect.x)*canvas.width/rect.width,(event.clientY-rect.y)*canvas.height/rect.height);if(target)client?.command(target.command,target.selectionIndex);}
 function leave(){release();client?.dispose();room.leave();onleave();}
 onMount(()=>{
  const unsubscribe=room.onEvent(event=>{if(event.type==='chat-focus'){chatOpen=Boolean(event.open);release();}});
  function key(event:KeyboardEvent){
   audio.unlock();if(room.managedChat&&event.key==='Enter'&&!event.isComposing&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!editingMenuTarget(event.target)){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat&&!chatOpen)openChat();return;}
   if(tutorialMode||playing&&!showRoom)return;const action=menuKey(event,editingMenuTarget(event.target));if(!action)return;event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;if(action==='back')leave();else confirmMenu(root.querySelector('.connection-panel'),'.start-button');
  }
  window.addEventListener('keydown',key,true);const observer=new ResizeObserver(resize);observer.observe(root);resize();let frame=0;function loop(now:number){draw(now);frame=requestAnimationFrame(loop);}frame=requestAnimationFrame(loop);
  return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('keydown',key,true);unsubscribe();client?.dispose();room.leave();audio.dispose();};
 });
</script>
<svelte:window onblur={release} onpointerdown={()=>audio.unlock()} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)release();}} />
<div class="remote-player" bind:this={root}>
 {#if tutorialMode}<TutorialDialog mode={tutorialMode} {settings} oncomplete={completeTutorial} />{/if}
 <canvas bind:this={canvas} onpointerdown={pointer} aria-label={tr('P{0} 리모트 게임 화면',[room.playerId+1])}></canvas>
 {#if playing&&!tutorialMode&&!showRoom}<InputController {settings} send={input} onchat={room.managedChat?openChat:()=>chat?.open()} />{/if}
 {#if !room.managedChat}<GameChat {room} bind:this={chat} active={playing&&!tutorialMode&&!showRoom} onchange={opened=>{chatOpen=opened;release();}} />{/if}
 {#if playing&&!room.managedChat}<button class="chat-toggle" onclick={()=>{release();showRoom=!showRoom;}}>{tr('방')}</button>{/if}
 {#if !playing||showRoom}<section class="connection-panel" class:connected={room.connected} aria-label={tr('리모트 플레이 연결')}>
  <header class="connection-heading"><h1><PixelText text="POLYTRIS" /></h1><p role="status">{status==='idle'?tr('친구의 게임에 참가'):status==='connecting'?tr('호스트 연결 중'):status==='disconnected'?tr('연결이 끊어졌습니다'):tr('P{0} · 호스트 시작 대기',[room.playerId+1])}</p>
   {#if error||room.error}<p role="alert">{tr(error||room.error)}</p>{/if}
  </header>
  {#if status==='idle'||status==='disconnected'}<button class="start-button" onclick={join}>{status==='idle'?tr('참가'):tr('다시 연결')}</button>{/if}
  {#if room.connected&&!room.managedChat}<LanChat {room} onfocus={release} />{/if}
  <div class="actions">{#if playing}<button class="secondary" data-menu-back onclick={()=>showRoom=false}>{tr('게임으로')}</button>{/if}<button class="secondary" data-menu-back={!playing?true:undefined} onclick={leave}>{tr('나가기')}</button></div>
 </section>{/if}
</div>
<style>
 .remote-player { width:100%;height:100%;position:relative;overflow:hidden;background:#100d1c; }canvas { position:absolute;width:100%;height:100%;object-fit:contain;image-rendering:pixelated;display:block;touch-action:none; }.connection-panel { position:absolute;inset:0;z-index:5;background:#21182fe8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:24px;overflow:auto; }.connection-panel :global(.chat) { max-width:560px; }h1 { color:#ffe66d;font-size:clamp(32px,8vw,64px);margin:0; }p { font-size:20px;margin:0;text-align:center; }.start-button { width:min(320px,100%); }.actions { display:flex;gap:12px; }.chat-toggle { position:absolute;z-index:4;right:12px;top:12px;background:#30213fcc;border:1px solid #93729d;color:#ffe2a4;padding:8px 16px;font-size:18px; }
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
