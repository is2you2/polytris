<script lang="ts">
 import { onMount } from 'svelte';
 import { pixelText } from '#lib/services/pixel-art.js';
 let { text }:{text:string}=$props();
 let root:HTMLSpanElement,canvas:HTMLCanvasElement;
 let painted=$state(false);
 function paint(){
  if(!root||!canvas)return;
  try{
   const style=getComputedStyle(root),rect=root.getBoundingClientRect(),size=parseFloat(style.fontSize),ratio=window.devicePixelRatio;
   const scale=Math.max(1,Math.floor((size>=40?2:1)*ratio))/ratio;
   canvas.width=Math.max(1,Math.ceil(rect.width/scale));canvas.height=Math.max(1,Math.ceil(rect.height/scale));
   canvas.style.left=`${(Math.round(rect.left*ratio)-rect.left*ratio)/ratio}px`;canvas.style.top=`${(Math.round(rect.top*ratio)-rect.top*ratio)/ratio}px`;
   canvas.style.width=`${canvas.width*scale}px`;canvas.style.height=`${canvas.height*scale}px`;
   const ctx=canvas.getContext('2d');if(!ctx){painted=false;return;}
   ctx.imageSmoothingEnabled=false;ctx.font=`${style.fontWeight} ${size/scale}px ${style.fontFamily}`;ctx.fillStyle=style.color;ctx.textBaseline='middle';
   ctx.letterSpacing=`${parseFloat(style.letterSpacing)/scale||0}px`;
   painted=pixelText(ctx,text,0,canvas.height/2);
  }catch{painted=false;}
 }
 $effect(()=>{text;if(root)paint();});
 onMount(()=>{
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(paint):undefined;observer?.observe(root);
  const parent=root.closest('button')??root.parentElement;
  const attributes=new MutationObserver(paint);if(parent)attributes.observe(parent,{attributes:true,attributeFilter:['class','style']});
  const refresh=()=>requestAnimationFrame(paint);
  for(const event of ['pointerenter','pointerleave','focus','blur'])parent?.addEventListener(event,refresh);
  let mounted=true;
  void document.fonts?.ready?.then(()=>{if(mounted)paint();}).catch(()=>{if(mounted)paint();});
  window.addEventListener('resize',refresh);paint();
  return ()=>{mounted=false;observer?.disconnect();attributes.disconnect();window.removeEventListener('resize',refresh);for(const event of ['pointerenter','pointerleave','focus','blur'])parent?.removeEventListener(event,refresh);};
 });
</script>
<span class="pixel-copy" class:painted style="color:inherit" bind:this={root}><span class="pixel-source">{text}</span><canvas bind:this={canvas} aria-hidden="true"></canvas></span>
<style>
 .pixel-copy { position:relative;display:inline-block;vertical-align:baseline;white-space:inherit; }
 .pixel-source { opacity:1; }
 .painted .pixel-source { opacity:0; }
 canvas { position:absolute;left:0;top:0;pointer-events:none;image-rendering:pixelated;visibility:hidden; }
 .painted canvas { visibility:visible; }
</style>
