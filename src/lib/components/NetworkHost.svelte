<script lang="ts">
 import { onMount, untrack } from 'svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import type { GameAudio } from '#lib/services/game-audio.js';
 import type { ControllerMessage } from '#lib/services/controller-input.js';
 import { createControllerInput } from '#lib/services/controller-input.js';
 import { createGame } from '#lib/services/game.svelte.js';
 import { createVersusMatch } from '#lib/services/computer-match.js';
 import { createCanvasInput } from '#lib/services/canvas-input.js';
 import { createCanvasHost } from '#lib/services/canvas-host.js';
 import { canvasPresentation, duelResolution } from '#lib/services/canvas-resolution.js';
 import { chooseBoardRows } from '#lib/services/board-profile.js';
 import { canvasPoint, hitTest } from '#lib/services/canvas-layout.js';
 import PixelText from './PixelText.svelte';
 import LanInvitation from './LanInvitation.svelte';
 import GameChat from './GameChat.svelte';
 import LanChat from './LanChat.svelte';
 import type { LanRoom } from '#lib/services/lan-room.svelte.js';
 import { createRemoteHost } from '#lib/services/remote-host.js';
 import { remoteResolution, STREAM_FPS } from '#lib/services/remote-media.js';
 import InputController from './InputController.svelte';
 let {app,settings,audio,room}:{app:App;settings:Settings;audio:GameAudio;room:LanRoom}=$props();
 const count=untrack(()=>app.playerCount),options={mode:'versus' as const,seed:1,rows:24};
 const sounds=Array.from({length:count},(_,i)=>untrack(()=>audio.player(i)));
 const games=sounds.map(sound=>createGame(options,true,cue=>sound.play(cue)));
 let match=createVersusMatch(games,options.seed),paused=false;
 let root:HTMLDivElement,canvas:HTMLCanvasElement;
 let host:ReturnType<typeof createCanvasHost>|undefined,remote:ReturnType<typeof createRemoteHost>|undefined;
 let chatOpen=$state(false),chat:GameChat;
 let started=$state(false),creating=$state(true),showRoom=$state(false),failure=$state('');
 const ready=$derived(Boolean(room.connected&&room.room&&room.room.slots.every(slot=>slot.playerId===0||room.peers[slot.playerId]==='ready')));
 let status=$state<string[]>(games.map((_,i)=>`P${i+1} 로컬 대전`));
 const pending=()=>games.some(game=>game.selectionPending);
 function reset(seed?:number){
  if(match.results&&pending())return;
  options.seed=seed??Math.floor(Math.random()*4294967296)>>>0;
  games.forEach(game=>game.restart());match=createVersusMatch(games,options.seed);paused=false;
 }
 function togglePause(){if(match.results)return;paused=!paused;games.forEach(game=>{if(paused)game.pause();else if(game.state.status==='paused')game.togglePause();});}
 function pause(){if(started&&!paused&&!match.results)togglePause();}
 function visibleState(i:number){const state=games[i].state;if(!match.results&&paused)return {...state,status:'paused' as const};if(!match.results&&state.status==='over')return {...state,status:'running' as const};return state;}
 function exit(){if(!match.results||!pending())app.open('home');}
 function leave(){app.open('home');}
 function requestStart(){if(ready)room.start();}
 async function createRoom(){creating=true;failure='';try{await room.host('versus',count);}catch(error){failure=error instanceof Error?error.message:'서버에 연결할 수 없습니다';}finally{creating=false;}}
 const inputs=games.map((game,i)=>createCanvasInput({
  get state(){return visibleState(i);},get selectionPending(){return Boolean(match.results&&game.selectionPending);},get selectedBlockIndex(){return game.selectedBlockIndex;},
  act:a=>game.act(a),moveSelection:n=>game.moveSelection(n),selectBlock:n=>game.selectBlock(n),confirmSelection:()=>game.confirmSelection(),togglePause,pause,restart:reset
 },()=>{if(i===0)exit();else{const generation=room.room?.slots[i]?.generation;if(generation!==undefined)room.send({type:'drop-peer',to:i,generation});}}));
 const receivers=inputs.map((input,i)=>createControllerInput(message=>input.dispatch(message,performance.now()),()=>visibleState(i).status));
 function receive(player:number,message:ControllerMessage){if(started&&(player!==0||!chatOpen||message.type!=='press'))receivers[player]?.(message);}
 function chatChanged(open:boolean){chatOpen=open;inputs[0].dispatch({type:'releaseAll'},performance.now());}
 function backgroundPause(){inputs[0].dispatch({type:'releaseAll'},performance.now());}
 function pointer(player:number,x:number,y:number){
  const surface=host?.surfaces[player];if(!started||player===0&&chatOpen||!surface?.layout||!inputs[player].ready(performance.now()))return;
  const target=hitTest(surface.layout.targets,(x*surface.width-surface.offsetX)/surface.scale,(y*surface.height-surface.offsetY)/surface.scale);
  if(target?.command==='pick-shape'&&target.selectionIndex!==undefined)games[player].selectBlock(target.selectionIndex);
  else if(target)inputs[player].dispatch({type:'command',command:target.command},performance.now());
 }
 function pointerdown(event:PointerEvent){event.preventDefault();canvas.focus();const r=canvas.getBoundingClientRect();pointer(0,(event.clientX-r.x)/r.width,(event.clientY-r.y)/r.height);}
 onMount(()=>{
  host=createCanvasHost(canvas,root,count);
  const resize=()=>{if(!host)return;const r=root.getBoundingClientRect(),ratio=window.devicePixelRatio;host.resize(0,r.width,r.height);const display=canvasPresentation(r.width,r.height,ratio,host.surfaces[0]);Object.assign(canvas.style,{width:`${display.width}px`,height:`${display.height}px`,left:`${display.left}px`,top:`${display.top}px`});options.rows=chooseBoardRows(host.surfaces[0].width,host.surfaces[0].height,true);};
  const observer=new ResizeObserver(resize);observer.observe(root);resize();for(let i=1;i<count;i++){const size=remoteResolution(root.clientWidth,root.clientHeight);host.resizeOriginal(i,size.width,size.height);}canvas.focus();
  remote=createRemoteHost(room,player=>{
   const video=host!.capture(player,STREAM_FPS),sound=sounds[player].capture();return new MediaStream([...video.getVideoTracks(),...(sound?.getAudioTracks()??[])]);
  },receive,pointer,(player,width,height)=>{const size=remoteResolution(width,height);host?.resizeOriginal(player,size.width,size.height);});
  const unsubscribe=room.onEvent(event=>{if(event.type==='match-start'&&event.match){reset(event.match.seed);started=true;showRoom=false;}if((event.type==='closed'||event.type==='room-closed')&&started){pause();showRoom=true;}});
  void createRoom();
  let frame=0,last=performance.now(),clock=0,endAge=0;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  function loop(now:number){
   const elapsed=Math.min(100,now-last);last=now;if(started)inputs.forEach(input=>input.tick(now));
   if(started&&!paused&&!match.results){clock+=elapsed;games.forEach(game=>game.tick(elapsed));match.tick(elapsed);if(match.results)sounds.forEach((sound,i)=>sound.play({kind:match.results![i]==='WIN'?'win':match.results![i]==='LOSE'?'lose':'draw'}));}
   endAge=match.results?endAge+elapsed:0;
   const texts:string[]=[];
   host?.render(i=>{const game=games[i];
    const state=visibleState(i),selection=Boolean(match.results&&game.selectionPending),eliminated=!match.results&&!paused&&game.state.status==='over';
    const view=({state,opponents:games.flatMap((other,id)=>id===i?[]:[{playerId:id,state:other.state,result:match.results?.[id]??null}]),chat:room.chats.slice(-3).map(message=>({...message,age:Date.now()-Date.parse(message.timestamp)})),bestScore:0,ghost:settings.ghost,mode:'versus' as const,localVersus:true,humanPlayers:true,playerId:i,playerCount:count,heading:`P${i+1}`,menuIndex:inputs[i].menuIndex,menuProgress:inputs[i].menuProgress(now),menuBlocked:Boolean(match.results&&pending()),eliminated,selectionPending:selection,selectedBlockIndex:game.selectedBlockIndex,result:match.results?.[i]??null,effects:game.effects,attack:game.attack,pressure:match.pressures[i],rotation:game.rotation,drops:game.drops,reducedMotion:settings.reducedMotion||reduced.matches,time:clock,endAge});
    texts.push(`P${i+1} · ${game.state.board.length}행 · ${game.state.pieces}개 배치 · ${selection?'최악의 블록 선택':match.results?.[i]??(paused?'일시정지':eliminated?'탈락':'플레이 중')}`);
    return view;
   });
   if(texts.some((text,i)=>text!==status[i]))status=texts;
   frame=requestAnimationFrame(loop);
  }
  frame=requestAnimationFrame(loop);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();unsubscribe();remote?.dispose();room.leave();host?.dispose();sounds.forEach(sound=>sound.stop());};
 });
</script>
<svelte:window onblur={backgroundPause} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)backgroundPause();}} />
<div class="canvas-game network-host" bind:this={root}>
 <canvas bind:this={canvas} tabindex="0" aria-label={status[0]} onpointerdown={pointerdown}>Canvas가 필요합니다.</canvas>
 {#if started&&!showRoom}<InputController {settings} send={message=>receive(0,message)} onchat={()=>chat?.open()} />{/if}
 <GameChat {room} bind:this={chat} active={started&&!showRoom} onchange={chatChanged} />
 {#if started}<button class="room-toggle" onclick={()=>{inputs[0].dispatch({type:'releaseAll'},performance.now());showRoom=!showRoom;}}>방</button>{/if}
 {#if !started||showRoom}<section class="room-panel" aria-label="LAN 대전 방"><h1><PixelText text="VS · 친구 초대" /></h1>
 {#if creating}<p role="status">서버 연결 중</p>{:else if failure}<p role="alert">{failure}</p><button class="secondary" onclick={createRoom}><PixelText text="다시 연결" /></button>{:else}<LanInvitation {room} /><div class="slots">{#each Array.from({length:count},(_,i)=>i) as i}<span class:ready={i===0||room.peers[i]==='ready'}>P{i+1} · {i===0?'호스트':room.peers[i]==='ready'?'준비 완료':room.room?.slots[i]?.connected?'연결 중':'참가 대기'}</span>{/each}</div>{#if !started}<button class="start-button" disabled={!ready} onclick={requestStart}><PixelText text="시작" /></button>{/if}<LanChat {room} onfocus={()=>inputs[0].dispatch({type:'releaseAll'},performance.now())} />{/if}
 {#if room.error}<p role="alert">{room.error}</p>{/if}<div class="room-actions">{#if started}<button class="secondary" onclick={()=>showRoom=false}>게임으로</button>{/if}<button class="secondary" onclick={leave}>방 나가기</button></div></section>{/if}
</div>
<style>
 .room-panel { position:absolute;inset:0;z-index:5;background:#21182ff5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:24px;overflow:auto; }h1 { margin:0;font-size:32px;color:#ffe66d; }.slots { display:flex;gap:12px 24px;flex-wrap:wrap;font-size:18px;color:#bca6c7; }.slots .ready { color:#a0f5bc; }.room-panel :global(.chat) { max-width:660px; }.room-panel .start-button { max-width:320px;width:100%; }.room-actions { display:flex;gap:12px; }button:disabled { opacity:.4; }.room-toggle { position:absolute;right:12px;top:12px;z-index:4;background:#30213fcc;border:1px solid #93729d;padding:8px 16px;font-size:18px;color:#ffe2a4; }
 @media(max-height:650px) { .room-panel { gap:12px;justify-content:flex-start; }h1 { font-size:26px; }.room-panel .start-button { padding:8px; }.room-panel :global(.messages) { max-height:60px; } }
</style>
