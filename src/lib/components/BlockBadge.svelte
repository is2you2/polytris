<script lang="ts">
 import { tr } from '#lib/services/i18n.js';
 import PixelText from './PixelText.svelte';
 import type { Shape } from '#lib/services/game-rules.js';
 let { shape }:{shape:Shape}=$props();
 const width=$derived(Math.max(...shape.cells.map(c=>c.x))+1);
 const height=$derived(Math.max(...shape.cells.map(c=>c.y))+1);
 const colors:Record<string,string>={mint:'#b8ef80',purple:'#a17ce0',orange:'#e9af70',blue:'#6e9ee0',pink:'#e88bb2',yellow:'#d8d96d',cyan:'#6dcacb',garbage:'#ec647e'};
</script>
<span class="block-badge">
 <svg viewBox={`0 0 ${width*12} ${height*12}`} role="img" aria-label={tr("{0}칸의 최악의 블록",[shape.cells.length])}><title>{shape.cells.length}{tr("칸의 최악의 블록")}</title>{#each shape.cells as cell}<rect x={cell.x*12+1} y={cell.y*12+1} width="10" height="10" fill={colors[shape.color]??'#ffa4c5'} />{/each}</svg><small><PixelText text={tr("{0}칸",[shape.cells.length])} /></small>
</span>
