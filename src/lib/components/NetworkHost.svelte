<script lang="ts">
 import {MAX_ROOM_PLAYERS,RECOMMENDED_ROOM_PLAYERS,ROOM_CAPACITIES,TEAM_IDS,defaultTeam,playerTint,type Team} from '#lib/services/multiplayer-limits.js';
 import {MAX_LOCAL_PLAYERS} from '#lib/services/local-controls.js';
 import {menuNavigate} from '#lib/services/menu-navigation.js';
 import { focusGame } from '#lib/services/focus.js';
 import { tr } from '#lib/services/i18n.js';
 import { menuKey,editingMenuTarget,confirmMenu } from '#lib/services/menu-keyboard.js';
 import { onMount, tick, untrack } from 'svelte';
 import { SvelteSet } from 'svelte/reactivity';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import type { GameAudio } from '#lib/services/game-audio.js';
 import type { ControllerMessage } from '#lib/services/controller-input.js';
 import { createControllerInput } from '#lib/services/controller-input.js';
 import { createBotController } from '#lib/services/bot-controller.js';
 import type { BotLevel } from '#lib/services/bot-planner.js';
 import { createGame } from '#lib/services/game.svelte.js';
 import {createTeamBattle} from '#lib/services/team-battle.js';
 import { createCoopGame } from '#lib/services/coop-game.svelte.js';
 import { createVersusMatch } from '#lib/services/computer-match.js';
 import { createCanvasInput } from '#lib/services/canvas-input.js';
 import { createCanvasHost } from '#lib/services/canvas-host.js';
 import { presentCanvas, LANDSCAPE_RESOLUTION } from '#lib/services/canvas-resolution.js';
 import { chooseBoardRows } from '#lib/services/board-profile.js';
 import { hitTest } from '#lib/services/canvas-layout.js';
 import type { CanvasView } from '#lib/services/canvas-renderer.js';
 import TutorialDialog from './TutorialDialog.svelte';
 import type { TutorialHistory } from '#lib/services/tutorial-history.js';
 import PixelText from './PixelText.svelte';
 import LanInvitation from './LanInvitation.svelte';
 import GameChat from './GameChat.svelte';
 import LanChat from './LanChat.svelte';
 import type { LanRoom } from '#lib/services/lan-room.svelte.js';
 import {createStateHost} from '#lib/services/state-host.js';
 import {canvasResolution} from '#lib/services/canvas-resolution.js';
 import InputController from './InputController.svelte';
 let {app,settings,audio,room,tutorials}:{app:App;settings:Settings;audio:GameAudio;room:LanRoom;tutorials:TutorialHistory}=$props();
 const mode=untrack(()=>app.mode==='coop'?'coop':'versus'),isCoop=mode==='coop';
 let capacity=$state(isCoop?16:4),teamMode=$state(false),teams=$state<Record<number,Team>>({}),lobbyPage=$state(0),savingLobby=$state(false),cameraPlayerId=$state(0);
 const visibleSlots=$derived(Array.from({length:capacity},(_,id)=>id).slice(lobbyPage*4,lobbyPage*4+4));
 const options={mode:'versus' as const,seed:1,rows:24,legacy:untrack(()=>settings.legacy)};
 let remote:ReturnType<typeof createStateHost>|undefined;
 let monitored=new Set<number>([0]);
 const sounds=Array.from({length:MAX_ROOM_PLAYERS},(_,i)=>untrack(()=>audio.player(i)));
 function soundCue(id:number,cue:import('#lib/services/game-sounds.js').SoundCue){if(isCoop||localSeats.includes(id))sounds[id].play(cue);if(isCoop){for(const slot of room.room?.slots??[])if(slot.owner==='remote')remote?.sound(slot.playerId,cue);}else remote?.sound(id,cue);}
 const games=sounds.map((sound,i)=>createGame(options,true,cue=>soundCue(i,cue)));
 let teamBattle=$state.raw<ReturnType<typeof createTeamBattle>|undefined>(undefined);
 let match=createVersusMatch(games,1),coop=createCoopGame([0,1],1,24,cue=>soundCue(0,cue),options.legacy),paused=false;
 let activeIds=$state<number[]>([0]),localSeats=$state<(number|null)[]>([0,null,null,null]);
 let root:HTMLDivElement,panels:HTMLDivElement[]=[];let canvas=$state<HTMLCanvasElement>(null!);
 let host:ReturnType<typeof createCanvasHost>|undefined;
 let chatOpen=$state(false),chat=$state<GameChat>();
 let mobileInput=$state(false);
 let tutorialDone=$state<boolean|null>(null);
 function completeTutorial(){tutorials.complete(mode);tutorialDone=true;}
 let started=$state(false),creating=$state(true),showRoom=$state(false),failure=$state(''),joinError=$state('');
 let status=$state<string[]>(games.map((_,i)=>tr("P{0} 참가 대기",[i+1])));
 let resize=()=>{},disposed=false,claims=Promise.resolve();const pendingProfiles=new SvelteSet<number>(),keyboardProfiles=new Set([0]),knownPads=new Set<number>(),localGenerations=new Map<number,number>();
 const levels:{id:BotLevel;name:string}[]=[{id:'easy',name:tr("쉬움")},{id:'normal',name:tr("보통")},{id:'hard',name:tr("어려움")}];
 let bots=$state<Record<number,BotLevel>>({});
 const botGenerations=new Map<number,number>(),pendingBots=new SvelteSet<number>();
 let botControllers:ReturnType<typeof createBotController>[]=[];
 const localIds=$derived(localSeats.filter((seat):seat is number=>seat!==null));
 const splitCoop=$derived(isCoop&&started&&activeIds.length>4&&localIds.length>1);
 const localViewProfiles=$derived.by(()=>{const seen=new Set<Team>();return localSeats.flatMap((seat,profile)=>{if(seat===null)return [];if(isCoop)return !splitCoop&&profile!==0?[]:[profile];if(teamBattle){const group=teamBattle.group(seat);if(group.members.length<=4){if(seen.has(group.team))return [];seen.add(group.team);}}return [profile];});});

 const occupiedIds=$derived(room.connected&&room.room?room.room.slots.filter(s=>s.connected).map(s=>s.playerId):[...localIds,...Object.keys(bots).map(Number)]);
 const ready=$derived(tutorialDone===true&&!creating&&!savingLobby&&pendingBots.size===0&&occupiedIds.length>=2&&(!teamMode||new Set(occupiedIds.map(teamFor)).size>=2)&&(!room.connected||room.room!.slots.every(s=>!s.connected||s.owner==='local'||s.owner==='computer'||room.peers[s.playerId]==='ready')));
 function teamFor(id:number):Team{return room.room?.slots[id]?.team??teams[id]??defaultTeam(id);}
 function battleResults():Readonly<Record<number,import('#lib/services/computer-match.js').MatchResult>>|null{return teamBattle?teamBattle.results:match.results;}
 function sharedGame(id:number){return isCoop?coop:teamBattle&&activeIds.includes(id)?teamBattle.group(id).game:undefined;}
 function controllerState(id:number){return sharedGame(id)?.playerState(id)??games[id].state;}
 function inputFor(id:number){const shared=sharedGame(id);return inputs[shared&&shared.state.status!=='running'?shared.playerIds[0]:id];}
 function teamSound(team:Team,cue:import('#lib/services/game-sounds.js').SoundCue){let played=false;for(const id of activeIds.filter(id=>teamFor(id)===team)){if(localIds.includes(id)&&!played){sounds[id].play(cue);played=true;}remote?.sound(id,cue);}}
 const pending=()=>isCoop?coop.selectionPending:teamBattle?teamBattle.groups.some(g=>g.game.selectionPending):activeIds.some(id=>!bots[id]&&games[id].selectionPending);

 // Selection belongs to the completed run, not a controller that may return later.
 function discardDisconnectedRecord(id:number){
  if(teamBattle){const group=teamBattle.groups.find(g=>g.members.includes(id));if(group&&group.game.state.status==='over'&&!group.members.some(member=>!bots[member]&&occupiedIds.includes(member)))group.game.discardRecord();return;}
  if(started&&!isCoop&&id!==0&&activeIds.includes(id)&&games[id].state.status==='over')games[id].discardRecord();
 }
 function discardAbsentRecords(){
  if(!started||isCoop||!battleResults())return;
  for(const id of activeIds)if(!occupiedIds.includes(id))discardDisconnectedRecord(id);
 }
 function releaseInputs(){inputs.forEach(input=>input.dispatch({type:'releaseAll'},performance.now()));}
 function releaseLocalInputs(){for(const seat of localSeats)if(seat!==null)inputs[seat].dispatch({type:'releaseAll'},performance.now());}
 function reset(seed?:number,roster=activeIds,matchTeams?:Record<number,Team>){
  if(started&&pending())return;
  options.seed=seed??Math.floor(Math.random()*4294967296)>>>0;activeIds=[...roster];
  options.rows=chooseBoardRows(host?.surfaces[0].renderWidth??LANDSCAPE_RESOLUTION.width,host?.surfaces[0].renderHeight??LANDSCAPE_RESOLUTION.height,true,isCoop?activeIds.length*6:10);
  teamBattle=undefined;
  if(isCoop){coop=createCoopGame(activeIds,options.seed,options.rows,cue=>soundCue(0,cue),options.legacy);soundCue(0,{kind:'start'});}
  else if(teamMode){const assignments=matchTeams??Object.fromEntries(activeIds.map(id=>[id,teamFor(id)]));teamBattle=createTeamBattle(activeIds,assignments,options.seed,(members,seed,team)=>createCoopGame(members,seed,options.rows,cue=>teamSound(team,cue),options.legacy,'versus'));for(const g of teamBattle.groups){if(g.members.every(id=>bots[id]))g.game.discardRecord();teamSound(g.team,{kind:'start'});}}
  else{games.forEach((game,i)=>{game.restart();if(!activeIds.includes(i))game.end();});match=createVersusMatch(games,options.seed,activeIds);}
  botControllers.forEach(bot=>bot.dispose());botControllers=[];
  if(!isCoop)for(const id of activeIds)if(bots[id]){if(teamBattle){botControllers.push(createBotController({get state(){const group=teamBattle!.group(id),state=group.game.playerState(id),board=state.board.map(row=>[...row]);for(const p of group.game.players)if(p.playerId!==id&&!p.waiting)for(const c of p.state.active.cells){const x=p.state.active.x+c.x,y=p.state.active.y+c.y;if(board[y]?.[x]==='')board[y][x]='garbage';}return {...state,board};},act:action=>teamBattle!.group(id).game.act(id,action),forceDrop:()=>teamBattle!.group(id).game.act(id,'drop')},bots[id]));}else{games[id].discardRecord();botControllers.push(createBotController(games[id],bots[id]));}}
  paused=false;releaseInputs();
 }
 function togglePause(){if(isCoop){coop.togglePause();return;}if(battleResults())return;if(teamBattle){paused=!paused;teamBattle.togglePause();return;}paused=!paused;activeIds.forEach(i=>{const game=games[i];if(paused)game.pause();else if(game.state.status==='paused')game.togglePause();});}
 function pause(){if(isCoop)coop.pause();else if(started&&!paused&&!battleResults())togglePause();}
 function visibleState(i:number){if(isCoop)return coop.playerState(i);const state=controllerState(i);if(!battleResults()&&paused)return {...state,status:'paused' as const};if(!battleResults()&&state.status==='over')return {...state,status:'running' as const};return state;}
 function exit(){if(!pending())app.open('home');}
 function requestStart(){if(!ready)return;audio.unlock();if(room.connected)room.start();else{reset(undefined,occupiedIds);started=true;showRoom=false;resize();}}
 async function createRoom(){
  if(started)return;creating=true;failure='';
  try{await room.host(mode,capacity);if(disposed)return;await room.configureRoom(capacity,teamMode);for(const seat of localSeats)if(seat!==null&&seat!==0){const result=await room.claimLocal(seat);localGenerations.set(seat,result.generation);}
   for(const [id,level] of Object.entries(bots)){const result=await room.configureComputer(Number(id),level);botGenerations.set(Number(id),result.generation);}}
  catch(error){failure=error instanceof Error?error.message:tr("서버에 연결할 수 없습니다");room.leave();}
  finally{creating=false;}
 }
 async function configureLobby(nextCapacity:number,nextTeamMode:boolean){
  if(started||creating||savingLobby)return;savingLobby=true;joinError='';
  try{if(occupiedIds.some(id=>id>=nextCapacity))throw Error(tr('참가 중인 플레이어보다 작은 방으로 변경할 수 없습니다'));
   if(room.connected)await room.configureRoom(nextCapacity,nextTeamMode);capacity=nextCapacity;teamMode=nextTeamMode;lobbyPage=Math.min(lobbyPage,Math.ceil(capacity/4)-1);
  }catch(error){joinError=error instanceof Error?error.message:String(error);}finally{savingLobby=false;}
 }
 async function changeTeam(id:number,team:Team){if(started)return;try{if(room.connected)await room.setTeam(id,team);teams={...teams,[id]:team};}catch(error){joinError=String(error);}}
 function claim(profile:number,preferred?:number,keyboard=true){
  if(!Number.isInteger(profile)||profile<0||profile>=MAX_LOCAL_PLAYERS||localIds.length>=MAX_LOCAL_PLAYERS||localSeats[profile]!==null||pendingProfiles.has(profile)||creating||disposed)return;
  if(keyboard)keyboardProfiles.add(profile);pendingProfiles.add(profile);joinError='';
  claims=claims.then(async()=>{
   if(disposed||localSeats[profile]!==null)return;
   const owned=room.connected?await room.claimLocal(preferred):null;
   const seat=owned?.playerId??(preferred??Array.from({length:capacity-1},(_,i)=>i+1).find(id=>!localSeats.includes(id)&&!bots[id]&&!pendingBots.has(id)&&(!started||activeIds.includes(id))));
   if(!keyboard&&!knownPads.has(settings.players[profile].gamepad!)){if(owned)await room.releaseLocal(owned.playerId,owned.generation);return;}
   if(seat===undefined||localSeats.includes(seat)||Boolean(bots[seat]))throw new Error(tr("빈 컨트롤러가 없습니다"));
   if(owned)localGenerations.set(seat,owned.generation);
   localSeats=localSeats.map((value,i)=>i===profile?seat:value);await tick();resize();
  }).catch(error=>joinError=error.message).finally(()=>pendingProfiles.delete(profile));
 }
 async function configureComputer(id:number,level:BotLevel|null){
  if(isCoop||started||creating||pendingBots.has(id))return;
  pendingBots.add(id);joinError='';
  try{
   if(room.connected){const result=await room.configureComputer(id,level,botGenerations.get(id)??room.room?.slots[id]?.generation);botGenerations.set(id,result.generation);}
   else if(localSeats.includes(id))throw new Error(tr("이미 연결된 컨트롤러입니다"));
   const next={...bots};if(level)next[id]=level;else delete next[id];bots=next;
  }catch(error){joinError=error instanceof Error?error.message:tr("컴퓨터를 연결하지 못했습니다");}
  finally{pendingBots.delete(id);}
 }
 async function disconnect(seat:number){
  const profile=localSeats.indexOf(seat);if(profile<=0)return;
  receivers[seat]({type:'releaseAll'});
  try{const slot=room.room?.slots[seat];if(room.connected&&slot)await room.releaseLocal(seat,localGenerations.get(seat)??slot.generation);
   keyboardProfiles.delete(profile);localGenerations.delete(seat);localSeats=localSeats.map(value=>value===seat?null:value);if(cameraPlayerId===seat)cameraPlayerId=0;discardDisconnectedRecord(seat);await tick();resize();
  }catch(error){joinError=error instanceof Error?error.message:tr("연결을 해제하지 못했습니다");}
 }
 function joinPad(index:number){
  knownPads.add(index);if(settings.players[0].gamepad===-1&&knownPads.size===1&&!settings.players.slice(1).some(p=>p.gamepad===index))return;
  let profile=settings.players.findIndex(p=>p.gamepad===index);
  if(profile<0){profile=settings.players.findIndex((p,i)=>i>0&&localSeats[i]===null&&p.gamepad===null);if(profile<0)return;settings.assignGamepad(profile,index);settings.save();}
  if(localSeats[profile]===null)claim(profile,undefined,false);
 }
 function padDisconnected(index:number){knownPads.delete(index);const profile=settings.players.findIndex(p=>p.gamepad===index);if(profile>0&&!keyboardProfiles.has(profile)){const seat=localSeats[profile];if(seat!==null)void disconnect(seat);}}
 const inputs=games.map((game,i)=>createCanvasInput({
  get state(){return visibleState(i);},get selectionPending(){return isCoop?coop.selectionPending:Boolean(battleResults()&&(sharedGame(i)?.selectionPending??game.selectionPending));},get selectedBlockIndex(){return sharedGame(i)?.selectedBlockIndex??game.selectedBlockIndex;},
  act:a=>sharedGame(i)?sharedGame(i)!.act(i,a):game.act(a),moveSelection:n=>sharedGame(i)?sharedGame(i)!.moveSelection(n):game.moveSelection(n),selectBlock:n=>sharedGame(i)?sharedGame(i)!.selectBlock(n):game.selectBlock(n),confirmSelection:()=>sharedGame(i)?sharedGame(i)!.confirmSelection():game.confirmSelection(),togglePause,pause,restart:()=>reset()
 },()=>{if(i===0||isCoop)exit();else if(localIds.includes(i))void disconnect(i);else{const generation=room.room?.slots[i]?.generation;if(generation!==undefined)room.send({type:'drop-peer',to:i,generation});}}));
 const receivers=inputs.map((input,i)=>createControllerInput(message=>{
  const menu=sharedGame(i)&&sharedGame(i)!.state.status!=='running'?inputs[sharedGame(i)!.playerIds[0]]:input;menu.dispatch(message,performance.now());
 },()=>visibleState(i).status));
 function receive(player:number,message:ControllerMessage){if(started&&activeIds.includes(player)){if((isCoop||teamBattle)&&localIds.includes(player)&&message.type==='press')cameraPlayerId=player;receivers[player]?.(message);}}
 function localReceive(profile:number,message:ControllerMessage){
  if(tutorialDone!==true||settings.inputSuspended&&message.type==='press')return;
  if(message.type==='press'){if(message.source.startsWith('key-'))keyboardProfiles.add(profile);const pad=message.source.match(/^pad-(\d+)-/);if(pad)knownPads.add(Number(pad[1]));}
  const seat=localSeats[profile];if(seat===null){if(message.type==='press')claim(profile,undefined,message.source.startsWith('key-'));return;}
  if(!started||showRoom){if(profile===0&&message.type==='press'){
   const action=message.button==='a'||message.button==='start'?'confirm':message.button==='b'?'back':['up','down','left','right'].includes(message.button)?message.button:null;
   const panel=root.querySelector<HTMLElement>('.room-panel');if(action&&panel)menuNavigate(panel,action as import('#lib/services/menu-gamepad.js').PadMenuAction,()=>started?showRoom=false:app.open('home'),'.start-button:not(:disabled)');
  }return;}
  if((showRoom||chatOpen)&&message.type==='press')return;receive(seat,message);
 }
 function openChat(){if(!room.openChat())void chat?.open();}
 function chatChanged(open:boolean){chatOpen=open;releaseLocalInputs();}
 function pointer(player:number,x:number,y:number){
  const index=player,surface=host?.surfaces[localSeats.indexOf(index)],input=inputFor(player);
  if(!started||(showRoom||chatOpen)&&localIds.includes(player)||!surface?.layout||!input.ready(performance.now()))return;
  const target=hitTest(surface.layout.targets,(x*surface.width-surface.offsetX)/surface.scale,(y*surface.height-surface.offsetY)/surface.scale);
  if(target?.command==='pick-shape'&&target.selectionIndex!==undefined){if(sharedGame(player))sharedGame(player)!.selectBlock(target.selectionIndex);else games[player].selectBlock(target.selectionIndex);}
  else if(target)input.dispatch({type:'command',command:target.command},performance.now());
 }
 function pointerdown(player:number,event:PointerEvent){event.preventDefault();const element=event.currentTarget as HTMLCanvasElement;focusGame(element);const r=element.getBoundingClientRect();pointer(localSeats[player]??0,(event.clientX-r.x)/r.width,(event.clientY-r.y)/r.height);}
 function syncHiddenSurface(player:number){
  const surface=host?.surfaces[player],panel=panels[player];if(!surface||!panel)return;
  Object.assign(surface.canvas.style,{width:`${surface.width}px`,height:`${surface.height}px`,left:'0px',top:'0px',transform:'none'});
  Object.assign(panel.style,{width:`${surface.width}px`,height:`${surface.height}px`});
 }
 function resizeRemote(player:number,width:number,height:number,pixelRatio=1){
  const size=canvasResolution(width,height,pixelRatio);host?.resize(player,size.width,size.height);syncHiddenSurface(player);
 }
 onMount(()=>{
  const pointerMedia=window.matchMedia('(pointer: coarse)');
  const updatePointer=()=>{mobileInput=pointerMedia.matches;};
  updatePointer();pointerMedia.addEventListener('change',updatePointer);
  tutorialDone=tutorials.has(mode);
  function lobbyKey(event:KeyboardEvent){
   if(tutorialDone!==true||settings.inputSuspended)return;
   if(room.managedChat&&event.key==='Enter'&&!editingMenuTarget(event.target)){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)openChat();return;}
   if(tutorialDone!==true||started&&!showRoom)return;
   const action=menuKey(event,editingMenuTarget(event.target));if(!action)return;
   event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;
   if(action==='back')app.open('home');else confirmMenu(root.querySelector('.room-panel'),'.room-actions button');
  }
  // Capture before controller bindings and chat fields consume Escape.
  window.addEventListener('keydown',lobbyKey,true);
  host=createCanvasHost(canvas,root,MAX_LOCAL_PLAYERS,canvasResolution);
  host.surfaces.forEach((surface,i)=>{if(i)panels[i].append(surface.canvas);surface.canvas.tabIndex=0;if(i)surface.canvas.addEventListener('pointerdown',event=>pointerdown(i,event));});
  resize=()=>{
   if(!host)return;
   host.surfaces.forEach((surface,i)=>{
    const visible=localViewProfiles.includes(i);surface.canvas.className=visible?'local-surface':'participant-surface';surface.canvas.setAttribute('aria-hidden',String(!visible));
    if(!visible){syncHiddenSurface(i);return;}Object.assign(panels[i].style,{width:'',height:''});const r=panels[i].getBoundingClientRect();if(!r.width||!r.height)return;
    host!.resize(i,r.width,r.height,window.devicePixelRatio);presentCanvas(surface.canvas,r,window.devicePixelRatio,surface);
   });
   const nextMonitored=new Set(isCoop?[0]:localIds);for(const id of monitored)if(!nextMonitored.has(id))sounds[id].monitor(false);for(const id of nextMonitored)if(!monitored.has(id))sounds[id].monitor(true);monitored=nextMonitored;
  };
  const observer=new ResizeObserver(resize);panels.forEach(panel=>observer.observe(panel));resize();
  remote=createStateHost(room,receive,(player,command,index)=>{
   if(!started||!activeIds.includes(player))return;
   const input=inputFor(player);if(!input.ready(performance.now()))return;
   if(command==='pick-shape'&&Number.isInteger(index)&&index!>=0&&index!<controllerState(player).collection.shapes.length){if(sharedGame(player))sharedGame(player)!.selectBlock(index!);else games[player].selectBlock(index!);}
   else if(['confirm-shape','previous-shapes','next-shapes','pause','resume','restart','exit'].includes(command))input.dispatch({type:'command',command:command as import('#lib/services/canvas-layout.js').CanvasCommand},performance.now());
  });
  const unsubscribe=room.onEvent(event=>{if(event.type==='chat-focus')chatChanged(Boolean(event.open));if(event.type==='peer-left'&&event.playerId!==undefined)discardDisconnectedRecord(event.playerId);if(event.type==='room-state')discardAbsentRecords();if(event.type==='match-start'&&event.match){reset(event.match.seed,event.match.playerIds,event.match.teams);started=true;showRoom=false;void tick().then(resize);}if((event.type==='closed'||event.type==='room-closed')&&started){pause();showRoom=true;}});
  void createRoom();
  let frame=0,last=performance.now(),clock=0,endAge=0;const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  function loop(now:number){
   const elapsed=Math.min(100,now-last);last=now;if(started)inputs.forEach(input=>input.tick(now));
   if(started){clock+=elapsed;if(isCoop)coop.tick(elapsed);else if(!paused&&!battleResults()){if(teamBattle){botControllers.forEach(bot=>bot.tick(elapsed));teamBattle.tick(elapsed);}else{activeIds.forEach(i=>games[i].tick(elapsed));botControllers.forEach(bot=>bot.tick(elapsed));match.tick(elapsed);}if(battleResults())activeIds.forEach(i=>soundCue(i,{kind:battleResults()![i]==='WIN'?'win':battleResults()![i]==='LOSE'?'lose':'draw'}));}}
   discardAbsentRecords();
   const coopPlayers=isCoop?coop.players:undefined,coopDrops=isCoop?coop.drops:undefined;
   const coopCounts=coopPlayers?.map(p=>tr("P{0} {1}개 배치",[p.playerId+1,p.state.pieces])).join(' · ');
   const pressures=isCoop?undefined:teamBattle?teamBattle.pressures:match.pressures;
   const teamFrames=teamBattle?new Map(teamBattle.groups.map(group=>[group.team,group.game.players])):undefined;
   const chatMessages=(room.managedChat?[]:room.chats).slice(-3).map(message=>({...message,age:Date.now()-Date.parse(message.timestamp)}));
   const finished=isCoop?coopPlayers![0].state.status==='over':Boolean(battleResults());endAge=finished?endAge+elapsed:0;
   const texts:string[]=[...status];
   const remoteIds=room.room?.slots.filter(slot=>slot.owner==='remote').map(slot=>slot.playerId)??[];
   const viewFor=(i:number)=>{
    const game=games[i],shared=sharedGame(i),group=teamBattle&&activeIds.includes(i)?teamBattle.group(i):undefined;
    const players=group?(teamFrames?.get(group.team)??group.game.players):coopPlayers;
    const state=players?.find(p=>p.playerId===i)?.state??visibleState(i),selection=isCoop?coop.selectionPending:Boolean(battleResults()&&(shared?.selectionPending??game.selectionPending));
    const eliminated=!isCoop&&!battleResults()&&!paused&&controllerState(i).status==='over',input=inputFor(i);
    const localMembers=!localIds.includes(i)?[]:group?(group.members.length<=4?localIds.filter(id=>group.members.includes(id)):[]):isCoop&&!splitCoop?localIds:[];
    const attack=group?players?.find(p=>p.playerId===i)?.attack:game.attack;
    const opponentBoards=group?teamBattle!.groups.filter(other=>other.team!==group.team).map(other=>({playerId:other.members[0],name:other.team,state:other.game.state,activePieces:(teamFrames?.get(other.team)??other.game.players).filter(p=>!p.waiting).map(p=>p.state.active),result:battleResults()?.[other.members[0]]??null})):isCoop?[]:activeIds.filter(id=>id!==i).sort((a,b)=>Number(games[a].state.status==='over')-Number(games[b].state.status==='over')||((a-i+MAX_ROOM_PLAYERS)%MAX_ROOM_PLAYERS)-((b-i+MAX_ROOM_PLAYERS)%MAX_ROOM_PLAYERS)).slice(0,3).map(id=>({playerId:id,name:bots[id]?`CPU ${id+1}`:undefined,state:games[id].state,result:battleResults()?.[id]??null}));
    const view:CanvasView={lobby:started?undefined:{playerId:i,mode,connected:occupiedIds.length,capacity},state,coopPlayers:players,teamNames:teamBattle?.teamNames,cameraPlayerId:localMembers.includes(i)&&localMembers.includes(cameraPlayerId)?cameraPlayerId:i,localCoopPlayers:localMembers.length>1?localMembers:undefined,opponents:opponentBoards,chat:chatMessages,bestScore:0,ghost:settings.ghost,mode,localVersus:true,humanPlayers:true,playerId:i,playerCount:activeIds.length,heading:isCoop?`CO-OP · P${i+1}`:group?`${group.team} · P${i+1}`:`P${i+1}`,menuIndex:input.menuIndex,menuProgress:input.menuProgress(now),menuBlocked:!isCoop&&Boolean(battleResults()&&pending()),eliminated,selectionPending:selection,selectedBlockIndex:shared?.selectedBlockIndex??game.selectedBlockIndex,result:isCoop?null:battleResults()?.[i]??null,effects:shared?.effects??game.effects,attack:isCoop?null:attack?{...attack,toLabel:group?.team,fromLabel:attack.from!==undefined?teamBattle?.teamNames[attack.from]:undefined}:null,pressure:pressures?.[i],rotation:shared?null:game.rotation,drops:shared?.drops??game.drops,reducedMotion:settings.reducedMotion||reduced.matches,time:clock,endAge};
    const text=isCoop?tr("CO-OP · {0}인 · {1}행 · {2}열 · {3} · {4}",[coopPlayers!.length,state.board.length,state.board[0].length,coopCounts,state.status]):tr("P{0} · {1}행 · {2}개 배치 · {3}",[i+1,state.board.length,state.pieces,selection?tr("최악의 블록 선택"):battleResults()?.[i]??(paused?tr("일시정지"):eliminated?tr("탈락"):tr("플레이 중"))]);
    const teamText=group?` · ${group.team} · ${players!.map(p=>tr('P{0} {1}개 배치',[p.playerId+1,p.state.pieces])).join(' · ')}`:'';
    texts[i]=(!started?`POLYTRIS · ${isCoop?'CO-OP':'VS'} · P${i+1} · ${tr('호스트 시작 대기')}`:text+teamText)+(i===0?Object.entries(bots).map(([id,level])=>tr(" · CPU {0} {1} {2}개 배치",[Number(id)+1,level,games[Number(id)].state.pieces])).join(''):'');return view;
   };
   host?.render(profile=>viewFor(localSeats[profile]??0),localViewProfiles);
   host?.surfaces.forEach((surface,profile)=>surface.canvas.setAttribute('aria-label',texts[localSeats[profile]??0]));
   remote?.tick(now);
   for(const id of remoteIds)if(remote?.needsView(id,now))remote.view(id,viewFor(id),now);
   if(texts.some((text,i)=>text!==status[i]))status=texts;frame=requestAnimationFrame(loop);
  }
  frame=requestAnimationFrame(loop);
  return ()=>{disposed=true;pointerMedia.removeEventListener('change',updatePointer);window.removeEventListener('keydown',lobbyKey,true);cancelAnimationFrame(frame);observer.disconnect();unsubscribe();remote?.dispose();botControllers.forEach(bot=>bot.dispose());room.leave();host?.dispose();sounds.forEach(sound=>sound.stop());};
 });
 function profileName(profile:number,includeKeyboard=true){const p=settings.players[profile];return [!includeKeyboard||p.keyboard===null?'':tr("키보드 {0}",[p.keyboard+1]),p.gamepad===null?'':p.gamepad===-1?tr("게임패드"):tr("패드 {0}",[p.gamepad+1])].filter(Boolean).join(' + ');}
 function slotOwner(id:number){if(bots[id])return tr("컴퓨터");if(id===0)return profileName(0)||tr("호스트");const profile=localSeats.indexOf(id);return profile>=0?profileName(profile):room.room?.slots[id]?.connected?tr("리모트 컨트롤러"):tr("참가 대기");}
</script>
<svelte:window onblur={releaseLocalInputs} />
<svelte:document onvisibilitychange={()=>{if(document.hidden)releaseLocalInputs();}} />
<div class="canvas-game network-host" class:cooperative={isCoop||Boolean(teamBattle)} bind:this={root}>
 {#if tutorialDone===false}<TutorialDialog {mode} {settings} oncomplete={completeTutorial} />{/if}
 <div class="local-screens" class:split={localViewProfiles.length>1} class:four={localViewProfiles.length>2}>
 {#each [0,1,2,3] as i}<div class="local-panel" class:offstage={!localViewProfiles.includes(i)} bind:this={panels[i]}>{#if i===0}<canvas bind:this={canvas} tabindex="0" aria-label={status[0]} onpointerdown={event=>pointerdown(0,event)}>{tr("Canvas가 필요합니다.")}</canvas>{/if}</div>{/each}
 </div>
 <InputController {settings} playerCount={4} sendPlayer={localReceive} onpadjoin={joinPad} onpaddisconnect={padDisconnected} onchat={room.managedChat?undefined:openChat} />
 {#if !room.managedChat}<GameChat {room} bind:this={chat} active={started&&!showRoom} onchange={chatChanged} />{/if}
 {#if started}<button class="room-toggle" onclick={()=>{releaseLocalInputs();showRoom=!showRoom;}}>{tr("방")}</button>{/if}
 {#if !started||showRoom}<section class="room-panel" aria-label={isCoop?tr("CO-OP 방"):tr("VS 방")}>
  <header><h1><PixelText text={isCoop?'CO-OP':'VS'} /></h1><span>{occupiedIds.length} / {capacity}</span></header>
  <div class="lobby-settings"><span class="local-limit">LOCAL {localIds.length}/4</span><label>{tr('방 인원')} <select aria-label={tr('방 인원')} value={capacity} disabled={started||creating||savingLobby} onchange={event=>configureLobby(Number(event.currentTarget.value),teamMode)}>{#each ROOM_CAPACITIES as value}<option value={value}>{value}</option>{/each}</select></label>{#if !isCoop}<button class="small" role="switch" aria-checked={teamMode} disabled={started||creating||savingLobby} onclick={()=>configureLobby(capacity,!teamMode)}>{tr('팀전')} {teamMode?'ON':'OFF'}</button>{/if}<div class="roster-pages"><button class="small" disabled={lobbyPage===0} aria-label={tr('이전 참가자')} onclick={()=>lobbyPage--}>←</button><span>{lobbyPage+1} / {Math.ceil(capacity/4)}</span><button class="small" disabled={(lobbyPage+1)*4>=capacity} aria-label={tr('다음 참가자')} onclick={()=>lobbyPage++}>→</button></div></div>
  {#if capacity>RECOMMENDED_ROOM_PLAYERS}<p class="network-warning" role="status">{tr('16명을 넘으면 호스트 기기와 네트워크 상태에 따라 조작과 화면이 지연될 수 있습니다.')}</p>{/if}
  <div class="room-actions">{#if !started}<button class="start-button" disabled={!ready} onclick={requestStart}><PixelText text={tr("시작")} /></button>{:else}<button class="secondary" onclick={()=>showRoom=false}>{tr("게임으로")}</button>{/if}<button class="secondary" onclick={()=>app.open('home')}>{tr("방 나가기")}</button></div>
  <div class="lobby-columns"><div class="controllers"><div class="slots">
  {#each visibleSlots as id}<article class="slot" class:ready={occupiedIds.includes(id)} style:--player={playerTint(id)}>
   <div class="slot-title"><b>P{id+1}</b><span>{slotOwner(id)}</span>{#if teamMode}<select class="team-select" aria-label={tr("P{0} 팀",[id+1])} disabled={started||creating||savingLobby} value={teamFor(id)} onchange={event=>changeTeam(id,event.currentTarget.value as Team)}>{#each TEAM_IDS as team}<option value={team}>{team}</option>{/each}</select>{/if}</div>
   <div class="slot-actions">{#if bots[id]}
    <select class="small" aria-label={tr("P{0} 컴퓨터 난이도",[id+1])} value={bots[id]} disabled={started||pendingBots.has(id)||creating} onchange={event=>configureComputer(id,event.currentTarget.value as BotLevel)}>{#each levels as level}<option value={level.id}>{level.name}</option>{/each}</select>
    <button class="small" disabled={started||pendingBots.has(id)||creating} onclick={()=>configureComputer(id,null)}>{tr("연결 해제")}</button>
   {:else if id>0&&localIds.includes(id)}<button class="small" onclick={()=>disconnect(id)}>{tr("연결 해제")}</button>
   {:else if id>0&&!occupiedIds.includes(id)}<div class="join-options">{#each settings.players as p,profile}{#if profile>0&&localSeats[profile]===null&&profileName(profile,!mobileInput)}<button class="small" disabled={creating||pendingProfiles.has(profile)} onclick={()=>claim(profile,id)}>{profileName(profile,!mobileInput)}</button>{/if}{/each}{#if !isCoop&&!started}<button class="small" disabled={creating||pendingBots.has(id)} onclick={()=>configureComputer(id,'normal')}>{tr("컴퓨터")}</button>{/if}<span>{tr("패드 START / QR")}</span></div>
   {:else if id>0}<span class="connection">{localIds.includes(id)||room.peers[id]==='ready'?tr("준비 완료"):tr("연결 중")}</span>{/if}</div>
  </article>{/each}</div>
  {#if joinError}<p role="alert">{tr(joinError)}</p>{/if}
  </div><div class="social-column" class:with-chat={room.connected&&!room.managedChat}><div class="invitation">{#if creating}<p role="status">{tr("서버 연결 중")}</p>{:else if failure}<p class="offline">{tr("로컬 플레이")}</p><p class="connection-error" role="alert">{failure}</p><button class="small" onclick={createRoom}>{tr("QR 초대 연결")}</button>{:else}<LanInvitation {room} />{/if}</div>
  {#if room.connected&&!room.managedChat}<LanChat {room} onfocus={releaseLocalInputs} />{/if}</div></div>
  {#if room.error&&room.connected}<p role="alert">{tr(room.error)}</p>{/if}
 </section>{/if}
</div>
<style>
 .local-limit{color:#a0f5bc;font-size:16px}.lobby-settings{display:flex;align-items:center;gap:12px;width:min(920px,100%);flex-shrink:0;flex-wrap:wrap}.lobby-settings label{display:flex;align-items:center;gap:8px;font-size:18px}.lobby-settings select,.team-select{font:inherit;color:#fff0d4;background:#30213f;padding:6px;border:1px solid #8d647f}.roster-pages{margin-left:auto;display:flex;gap:10px;align-items:center;font-size:16px}.team-select{max-width:64px}.network-warning{width:min(920px,100%);margin:0;color:#ffe66d;font-size:16px;flex-shrink:0}
 .cooperative .room-toggle{top:auto;right:auto;left:12px;bottom:68px}
 @media(pointer:coarse){.cooperative .room-toggle{left:auto;right:68px;bottom:12px}}
 .local-screens{position:absolute;inset:0;display:grid;gap:8px}.local-screens.split{grid-template-columns:repeat(2,minmax(0,1fr))}.local-screens.four{grid-template-rows:repeat(2,minmax(0,1fr))}.local-panel{position:relative;min-width:0;min-height:0;overflow:hidden}.local-panel.offstage{position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none}.local-panel :global(canvas){position:absolute;display:block;touch-action:none;outline:none;image-rendering:pixelated}.room-panel{position:absolute;inset:0;z-index:5;background:#21182ff5;display:flex;flex-direction:column;align-items:center;gap:14px;padding:20px;overflow:hidden;box-sizing:border-box}.room-panel>header{display:flex;align-items:center;justify-content:space-between;width:min(920px,100%);color:#a88dad;font-size:24px}h1{margin:0;font-size:40px;color:#ffe66d}.lobby-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(240px,.85fr);gap:24px;width:min(920px,100%)}.controllers{display:flex;flex-direction:column;gap:16px}.slots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.slot{padding:12px;border:2px dashed #594361;background:#191329;height:194px;flex-shrink:0;box-sizing:border-box;display:flex;flex-direction:column;min-width:0}.slot-actions{flex:1;min-height:0;overflow:visible}.slot-actions>.small{width:100%;margin-bottom:6px}select.small{color:inherit}.slot.ready{border-style:solid;border-color:var(--player);background:#30213f}.slot-title{display:flex;align-items:center;gap:12px;margin-bottom:8px;min-height:36px;flex-shrink:0}.slot b{font-size:28px;color:var(--player)}.slot-title>span{font-size:18px;overflow-wrap:anywhere;color:#cfb4d4}.join-options{display:flex;flex-direction:column;gap:8px}.join-options>span,.connection{font-size:15px;color:#a88dad}.small{font-size:16px;border:1px solid #775c80;background:#49334f;padding:7px 10px}.social-column{min-height:0;display:grid;grid-template-rows:auto minmax(220px,1fr);gap:16px;min-width:0}.social-column :global(.chat){contain:size;display:flex;flex-direction:column;flex:1;min-height:0;height:auto}.social-column :global(.messages){height:0;min-height:0;flex:1}.room-panel>header,.lobby-columns{flex-shrink:0}.lobby-columns{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;grid-template-rows:minmax(440px,1fr)}.social-column>.invitation{flex-shrink:0}.social-column :global(.qr svg){width:128px}.social-column :global(.invitation){gap:12px;width:100%}.social-column :global(.address){font-size:16px;padding:10px}.room-panel .start-button{width:100%;font-size:28px;margin:0;padding:12px 20px}.room-actions{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;width:min(920px,100%);flex-shrink:0;align-items:stretch}.room-actions>.secondary{margin:0;padding:12px 20px;font-size:22px;white-space:nowrap}button:disabled{opacity:.4}.room-toggle{position:absolute;right:12px;top:12px;z-index:4;background:#30213fcc;border:1px solid #93729d;padding:8px 16px;font-size:18px;color:#ffe2a4}.invitation{width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0}.connection-error{font-size:15px;color:#ffb3c9;overflow-wrap:anywhere;max-width:100%;margin:8px 0;text-align:center}.offline{color:#a0f5bc;font-size:24px}
 @media(max-width:650px){.lobby-columns{grid-template-columns:1fr;grid-template-rows:auto auto;align-content:start;gap:12px}.slots{gap:8px}.slot{height:auto;min-height:112px}.slot-title{min-height:28px;margin-bottom:6px}.slot-title>span{font-size:15px}.join-options{gap:5px}.join-options>.small{padding:5px 8px}.slot-actions{min-height:24px}.controllers{gap:8px}.social-column{grid-template-rows:auto 180px;gap:12px}.social-column :global(.chat){flex:none;height:180px}.room-panel{padding:16px}.slot{padding:10px}.invitation :global(.invitation){flex-direction:row;gap:12px;width:100%}.invitation :global(.qr svg){width:104px}.invitation :global(.addresses){flex:1 1 0;width:0}.social-column :global(.chat){min-height:160px}.social-column :global(.messages){min-height:60px}.local-screens.split:not(.four){grid-template-columns:1fr;grid-template-rows:repeat(2,minmax(0,1fr))}}
 @media(max-height:650px){.room-panel{gap:12px;padding:16px}h1{font-size:30px}.slot{height:186px;padding:10px}.slot-title{margin-bottom:6px}.social-column :global(.chat){min-height:210px}.social-column :global(.messages){min-height:110px}.room-panel .start-button{padding:10px}.lobby-columns{gap:16px}}
 @media(max-width:650px) and (max-height:650px){.slot{height:auto;min-height:112px}.social-column :global(.chat){min-height:160px}.social-column :global(.messages){min-height:60px}}
 .social-column:not(.with-chat){grid-template-rows:auto;align-content:start}
</style>
