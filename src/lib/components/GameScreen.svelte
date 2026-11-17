<script lang="ts">
 import type { GameAudio } from '#lib/services/game-audio.js';
 import LocalVersus from './LocalVersus.svelte';
 import ComputerVersus from './ComputerVersus.svelte';
 import CanvasGame from './CanvasGame.svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 let { app, settings, audio }: { app:App; settings:Settings;audio:GameAudio } = $props();
</script>
{#if app.local}<LocalVersus {app} {settings} {audio} />{:else if app.computer}<ComputerVersus {app} {settings} {audio} />{:else}<CanvasGame {app} {settings} {audio} />{/if}
