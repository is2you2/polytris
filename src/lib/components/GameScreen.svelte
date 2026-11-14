<script lang="ts">
 import CanvasGame from './CanvasGame.svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 let { app, settings }: { app:App; settings:Settings } = $props();
</script>
<CanvasGame {app} {settings} />
