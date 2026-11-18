<script lang="ts">
 import TutorialGate from './TutorialGate.svelte';
 import type { TutorialHistory } from '#lib/services/tutorial-history.js';
 import type { GameAudio } from '#lib/services/game-audio.js';
 import type { LanRoom } from '#lib/services/lan-room.svelte.js';
 import NetworkHost from './NetworkHost.svelte';
 import CanvasGame from './CanvasGame.svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 let { app, settings, audio, room, tutorials }: { app:App; settings:Settings;audio:GameAudio;room:LanRoom;tutorials:TutorialHistory } = $props();
</script>
{#if app.mode!=='single'}<NetworkHost {app} {settings} {audio} {room} {tutorials} />{:else}<TutorialGate mode="single" {settings} history={tutorials}><CanvasGame {app} {settings} {audio} /></TutorialGate>{/if}
