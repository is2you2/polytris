<script lang="ts">
 import { dimensions, type Shape } from '#lib/services/game-rules.js';
 let { shape }: { shape: Shape } = $props();
 const size = $derived(dimensions(shape.cells));
 const occupied = $derived(new Set(shape.cells.map(cell => cell.y * size.width + cell.x)));
</script>
<div class="shape-preview" style:--columns={size.width} style:--rows={size.height} style:grid-template-columns={`repeat(${size.width}, 1fr)`} style:aspect-ratio={`${size.width}/${size.height}`} aria-label={`${shape.cells.length}칸 블록`}>
 {#each Array(size.width * size.height) as _, index}<i class="cell {occupied.has(index) ? shape.color : 'empty'}"></i>{/each}
</div>
