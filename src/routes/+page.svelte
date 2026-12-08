<script lang="ts">
 import {initializeEmberInput} from '#lib/services/ember-session.js';
 import {createMenuGamepad} from '#lib/services/menu-gamepad.js';
 import {keyboardChord} from '#lib/services/control-bindings.js';
 import {menuNavigate} from '#lib/services/menu-navigation.js';
 import { focusGame } from '#lib/services/focus.js';
 import { tr, language, initializeLanguage } from '#lib/services/i18n.js';
 import { menuKey,editingMenuTarget,confirmMenu } from '#lib/services/menu-keyboard.js';
	import PixelText from '#lib/components/PixelText.svelte';
	import { onMount } from 'svelte';
	import CreditsScreen from '#lib/components/CreditsScreen.svelte';
	import MainMenu from '#lib/components/MainMenu.svelte';
	import MultiplayerSetup from '#lib/components/MultiplayerSetup.svelte';
 import { createTutorialHistory } from '#lib/services/tutorial-history.js';
	import GameScreen from '#lib/components/GameScreen.svelte';
	import LeaderboardScreen from '#lib/components/LeaderboardScreen.svelte';
	import OptionsScreen from '#lib/components/OptionsScreen.svelte';
	import RemotePlayer from '#lib/components/RemotePlayer.svelte';
 import { createLanRoom, roomFromUrl } from '#lib/services/lan-room.svelte.js';
	import { createGameAudio } from '#lib/services/game-audio.js';
	import { createApp } from '#lib/services/app.svelte.js';
	import { createSettings } from '#lib/services/settings.svelte.js';
	import './app.css';
	const app = createApp();
	const settings = createSettings();
 const audio=createGameAudio(),room=createLanRoom(),tutorials=createTutorialHistory();
 let participantRoom=$state<string|null>(null);
 let optionsTab=$state('display');
 $effect(()=>audio.setVolume(settings.soundVolume));
	onMount(() => {const systemLanguages=window.polytrisDesktop?.systemLanguages;initializeLanguage(systemLanguages?.length?systemLanguages:undefined);settings.load();const disposeEmber=initializeEmberInput(settings);
 const padMenu=createMenuGamepad(()=>settings.players[0],action=>{audio.unlock();menuNavigate(content,action,()=>{const back=content.querySelector<HTMLButtonElement>('[data-menu-back]');if(back)back.click();else if(app.screen!=='home')app.open('home');});});let menuFrame=0;
 const pollMenu=(now:number)=>{let pads:readonly (Gamepad|null)[]=[];try{pads=navigator.getGamepads?.()??[];}catch{}
 const modal=content?.querySelector('[role="dialog"],[data-menu-input-capture="true"],[data-attract-demo="true"]');const eligible=!settings.inputSuspended&&!modal&&((app.screen!=='game'&&!participantRoom)||Boolean(participantRoom&&content?.querySelector('.connection-panel')));
 padMenu.poll(pads,now,eligible,app.screen+':'+optionsTab+':'+Boolean(participantRoom));menuFrame=requestAnimationFrame(pollMenu);};menuFrame=requestAnimationFrame(pollMenu);
 participantRoom=roomFromUrl(location.href);const unlock=()=>audio.unlock();window.addEventListener('keydown',unlock,true);return ()=>{cancelAnimationFrame(menuFrame);disposeEmber();window.removeEventListener('keydown',unlock,true);room.leave();audio.dispose();};});
	let content: HTMLElement;
	$effect(() => { app.screen; if (content) focusGame(content); });
</script>
<svelte:head><title>{$language && tr("POLYTRIS — 느긋하고 엉뚱한 블록 파티")}</title><meta name="description" content={$language && tr("느긋한 속도, 제멋대로인 모양. 천천히 쌓고 함께 웃는 폴리트리스 블록 파티.")} /></svelte:head>
<svelte:window onpointerdown={()=>audio.unlock()} onkeydown={(event) => {
 audio.unlock();
 if (settings.inputSuspended||event.defaultPrevented||app.screen === 'game'||participantRoom) return;
 const editing=editingMenuTarget(event.target),control=editing?undefined:Object.entries(settings.keyboard).find(([,chord])=>chord===keyboardChord(event))?.[0];
 const action=control==='a'||control==='start'?'confirm':control==='b'?'back':control?null:menuKey(event,editing);
 if(action){event.preventDefault();if(event.repeat)return;if(action==='back'){if(app.screen!=='home')app.open('home');}else confirmMenu(content);return;}
 if (!editing&&((control&&['up','down','left','right'].includes(control))||!control&&['ArrowDown','ArrowUp'].includes(event.key))) {
  event.preventDefault();menuNavigate(content,(control??(event.key==='ArrowDown'?'down':'up')) as import('#lib/services/menu-gamepad.js').PadMenuAction,()=>app.open('home'));
 }
}} />
<div class="app-shell" class:menu-screen={!participantRoom&&app.screen === 'home'} class:in-game={Boolean(participantRoom)||app.screen === 'game'} class:reduced-motion={settings.reducedMotion}>
 <div class="ambient" aria-hidden="true"></div>
 <main bind:this={content} tabindex="-1">{#key $language}{#if participantRoom}<RemotePlayer roomId={participantRoom} {settings} {tutorials} onleave={()=>{participantRoom=null;history.replaceState(null,'',location.pathname);}} />{:else if app.screen === 'home'}<MainMenu {app} {settings} {audio} />{:else if app.screen === 'setup'}<MultiplayerSetup {app} {settings} />{:else if app.screen === 'game'}<GameScreen {app} {settings} {audio} {room} {tutorials} />{:else if app.screen === 'credits'}<CreditsScreen {app} />{:else if app.screen === 'leaderboard'}<LeaderboardScreen {app} />{:else}<OptionsScreen {app} {settings} bind:tab={optionsTab} />{/if}{/key}</main>
 {#if !participantRoom&&app.screen !== 'game' && app.screen !== 'home'}<div class="system-bar"><span><PixelText text={tr("↑ ↓ 선택 · Enter 확인 · Esc 돌아가기")} /></span><span><PixelText text="POLYTRIS" /></span></div>{/if}
</div>
