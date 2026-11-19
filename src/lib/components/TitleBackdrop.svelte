<script lang="ts">
 import { onMount } from 'svelte';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { createTitleBlocks } from '#lib/services/title-blocks.js';
 import { canvasResolution,presentCanvas } from '#lib/services/canvas-resolution.js';
 import { dimensions } from '#lib/services/game-rules.js';
 import { partyColors } from '#lib/services/party-art.js';
 let {settings}:{settings:Settings}=$props();
 let root:HTMLDivElement,canvas:HTMLCanvasElement;
 onMount(()=>{
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const blocks=createTitleBlocks(),reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,last=0,clock=0,previous=performance.now(),wasReduced=false;
  function resize(){
   const rect=root.getBoundingClientRect();if(!rect.width||!rect.height)return;
   const size=canvasResolution(rect.width,rect.height,devicePixelRatio);
   if(canvas.width!==size.width)canvas.width=size.width;
   if(canvas.height!==size.height)canvas.height=size.height;
   presentCanvas(canvas,rect,devicePixelRatio,size);
   const still=settings.reducedMotion||reduced.matches;
   paint(clock,still);last=performance.now();wasReduced=still;
  }
  function tile(x:number,y:number,size:number,color:string){
   x=Math.round(x);y=Math.round(y);size=Math.round(size);
   ctx!.fillStyle='#100d1c';ctx!.fillRect(x,y,size,size);
   ctx!.fillStyle=color;ctx!.fillRect(x+1,y+1,size-2,size-2);
   ctx!.fillStyle='#fff3cf';ctx!.globalAlpha*=.6;ctx!.fillRect(x+3,y+3,size-6,2);ctx!.fillRect(x+3,y+3,2,size-6);ctx!.globalAlpha/=.6;
   ctx!.fillStyle='#100d1c';ctx!.fillRect(x+3,y+size-4,size-5,2);
  }
  function paint(time:number,still:boolean){
   const w=canvas.width,h=canvas.height;ctx!.clearRect(0,0,w,h);ctx!.imageSmoothingEnabled=false;
   // Floating squares use the same bevel and proportions as the growing piece.
   for(let i=0;i<24;i++){
    const size=8+i%3*4,x=(i*137+29)%w+Math.sin(time/2700+i)*12;
    const y=((i*83+17+time*(.012+i%4*.004))%(h+60))-30;
    ctx!.globalAlpha=.16+(i%3)*.035;tile(x,y,size,partyColors[i%partyColors.length]);
   }
   const state=blocks.frame(still?1400:time),bounds=dimensions(state.shape.cells),cell=Math.max(20,Math.min(54,Math.floor(Math.min(w,h)/10)));
   const x=Math.round((w-bounds.width*cell)/2),y=Math.round(h*.44-bounds.height*cell/2+state.fall*state.fall*(h+cell*bounds.height));
   for(const [i,block] of state.cells.entries()){
    ctx!.globalAlpha=state.phase==='grow'&&i===state.count-1?.38:.2;
    tile(x+block.x*cell,y+block.y*cell,cell,partyColors[(state.target-4)%partyColors.length]);
   }
   ctx!.globalAlpha=1;
   canvas.dataset.cells=String(state.count);canvas.dataset.target=String(state.target);canvas.dataset.phase=state.phase;
  }
  function loop(now:number){
   const elapsed=now-previous;previous=now;const still=settings.reducedMotion||reduced.matches;
   if(!document.hidden){if(!still)clock+=Math.min(100,elapsed);if(still!==wasReduced||!still&&now-last>=1000/30){paint(clock,still);last=now;wasReduced=still;}}
   frame=requestAnimationFrame(loop);
  }
  const observer=new ResizeObserver(resize);observer.observe(root);resize();frame=requestAnimationFrame(loop);
  return ()=>{cancelAnimationFrame(frame);observer.disconnect();};
 });
</script>
<div class="title-backdrop" bind:this={root} aria-hidden="true"><canvas bind:this={canvas}></canvas></div>
<style>
 .title-backdrop{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden}.title-backdrop canvas{position:absolute;image-rendering:pixelated}
</style>
