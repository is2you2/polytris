<script lang="ts">
 import ComputerVersus from './ComputerVersus.svelte';
 import CanvasGame from './CanvasGame.svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 let { app, settings }: { app:App; settings:Settings } = $props();
</script>
{#if app.computer}<ComputerVersus {app} {settings} />{:else}<CanvasGame {app} {settings} />{/if}
