<script lang="ts">
 import { onMount,type Snippet } from 'svelte';
 import type { Mode } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import type { TutorialHistory } from '#lib/services/tutorial-history.js';
 import TutorialDialog from './TutorialDialog.svelte';
 let {mode,settings,history,children}:{mode:Mode;settings:Settings;history:TutorialHistory;children:Snippet}=$props();
 let done=$state<boolean|null>(null);
 onMount(()=>{done=history.has(mode);});
 function complete(){history.complete(mode);done=true;}
</script>
{#if done}{@render children()}{:else if done===false}<TutorialDialog {mode} {settings} oncomplete={complete} />{/if}
