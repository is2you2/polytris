<script lang="ts">
 import type { Action } from '#lib/services/game-rules.js';
 import { directionControls, actionControls } from '#lib/services/game-controls.js';
 let { disabled, holdUsed, onpress, onrelease, onaction, onpause }: {
  disabled: boolean; holdUsed: boolean;
  onpress: (event: PointerEvent, action: Action) => void;
  onrelease: (event: PointerEvent) => void;
  onaction: (action: Action) => void;
  onpause: () => void;
 } = $props();
</script>
<div class="game-controller" role="group" aria-label="게임 컨트롤러">
 <div class="d-pad" role="group" aria-label="방향키: 좌우 이동, 상하 회전">
  {#each directionControls as control}<button class="d-pad-{control.position}" aria-label={control.label} {disabled} onpointerdown={(event) => onpress(event, control.action)} onpointerup={onrelease} onpointercancel={onrelease} onlostpointercapture={onrelease} onclick={(event) => { if (event.detail === 0) onaction(control.action); }}>{control.text}</button>{/each}
  <span class="d-pad-center" aria-hidden="true">✣</span>
 </div>
 <button class="controller-start" {disabled} onclick={onpause}><span>ENTER</span><small>일시정지</small></button>
 <div class="action-pad">{#each actionControls as control}<div class="action-control"><button class="action-{control.button.toLowerCase()}" aria-label={`${control.button} · ${control.label} (${control.key})`} disabled={disabled || control.action === 'hold' && holdUsed} onpointerdown={(event) => onpress(event, control.action)} onpointerup={onrelease} onpointercancel={onrelease} onlostpointercapture={onrelease} onclick={(event) => { if (event.detail === 0) onaction(control.action); }}>{control.button}</button><span>{control.label}</span><kbd>{control.key}</kbd></div>{/each}</div>
</div>
