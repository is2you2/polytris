import { getLanguage,withLanguage,type Locale } from './i18n.ts';
import { createFrameRateLimit } from './frame-rate.ts';
import { canvasResolution, CAPTURE_FPS, LANDSCAPE_RESOLUTION } from './canvas-resolution.ts';
import { renderArena, type CanvasView } from './canvas-renderer.ts';
import type { ArenaLayout } from './canvas-layout.ts';
export type PlayerSurface = { playerId:number; canvas:HTMLCanvasElement; width:number; height:number; renderWidth:number;renderHeight:number;scale:number;offsetX:number;offsetY:number; layout:ArenaLayout|null };
/** Host owns all surfaces; remote rendering has its own bounded cadence. */
export function createCanvasHost(local:HTMLCanvasElement,container:HTMLElement,playerCount:number,resolution=canvasResolution){
 if(!Number.isInteger(playerCount)||playerCount<1||playerCount>4)throw new RangeError('Player count must be between 1 and 4');
 const streams=new Map<number,MediaStream>();
 const renderers=new Map<number,{view:(playerId:number)=>CanvasView;locale:Locale}>();
 const remoteRenderLimits=new Map<number,ReturnType<typeof createFrameRateLimit>>();
 let disposed=false;
 const surfaces:PlayerSurface[]=Array.from({length:playerCount},(_,playerId)=>{
  const canvas=playerId===0?local:document.createElement('canvas');
  canvas.dataset.playerId=String(playerId);
  if(playerId){canvas.className='participant-surface';canvas.setAttribute('aria-hidden','true');container.append(canvas);}
  return {playerId,canvas,width:LANDSCAPE_RESOLUTION.width,height:LANDSCAPE_RESOLUTION.height,renderWidth:LANDSCAPE_RESOLUTION.width,renderHeight:LANDSCAPE_RESOLUTION.height,scale:1,offsetX:0,offsetY:0,layout:null};
 });
 function get(playerId:number){if(disposed)throw new Error('Canvas host is disposed');const surface=surfaces[playerId];if(!surface)throw new RangeError('Unknown player');return surface;}
 function syncElementSize(surface:PlayerSurface){
  surface.canvas.style.transform='none';
  surface.canvas.style.width=`${surface.width}px`;surface.canvas.style.height=`${surface.height}px`;
 }
 function resize(playerId:number,width:number,height:number,_ratio=1){
  const surface=get(playerId);const size=resolution(width,height,_ratio);surface.width=size.width;surface.height=size.height;
  surface.renderWidth=size.width;surface.renderHeight=size.height;surface.scale=1;surface.offsetX=0;surface.offsetY=0;
  const w=size.width,h=size.height;
  if(surface.canvas.width!==w||surface.canvas.height!==h){
   surface.canvas.width=w;surface.canvas.height=h;remoteRenderLimits.get(playerId)?.reset();
   const renderer=renderers.get(playerId);if(renderer)draw(surface,renderer);
  }
  syncElementSize(surface);
 }
 function draw(s:PlayerSurface,renderer:{view:(playerId:number)=>CanvasView;locale:Locale}){
  const ctx=s.canvas.getContext('2d');if(!ctx)throw new Error('Canvas 2D is unavailable');
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#100d1c';ctx.fillRect(0,0,s.width,s.height);ctx.imageSmoothingEnabled=false;
  ctx.setTransform(s.scale,0,0,s.scale,s.offsetX,s.offsetY);
  s.layout=withLanguage(renderer.locale,()=>renderArena(ctx,s.renderWidth,s.renderHeight,renderer.view(s.playerId)));
 }
 surfaces.forEach(surface=>resize(surface.playerId,LANDSCAPE_RESOLUTION.width,LANDSCAPE_RESOLUTION.height));
 return {
  surfaces,
  resize,
  render(view:(playerId:number)=>CanvasView,players?:readonly number[],remotePlayers:readonly number[]=[],now=performance.now(),locales?:Readonly<Record<number,Locale>>){
   if(disposed)return;
   for(const s of surfaces){
    if(players&&!players.includes(s.playerId))continue;
    const renderer={view,locale:locales?.[s.playerId]??getLanguage()};renderers.set(s.playerId,renderer);
    if(remotePlayers.includes(s.playerId)){
     let limit=remoteRenderLimits.get(s.playerId);
     if(!limit){limit=createFrameRateLimit(CAPTURE_FPS);remoteRenderLimits.set(s.playerId,limit);}
     // Decide before constructing views, drawing the board, or updating its HUD.
     if(!limit.accept(now))continue;
    }else remoteRenderLimits.delete(s.playerId);
    draw(s,renderer);
   }
  },
  capture(playerId:number,fps=CAPTURE_FPS){
   fps=Math.min(CAPTURE_FPS,fps);const s=get(playerId);
   if(!streams.has(playerId)){if(typeof s.canvas.captureStream!=='function')throw new Error('Canvas streaming is unavailable');streams.set(playerId,s.canvas.captureStream(fps));}
   return streams.get(playerId)!;
  },
  dispose(){if(disposed)return;disposed=true;for(const stream of streams.values())stream.getTracks().forEach(track=>track.stop());streams.clear();remoteRenderLimits.clear();renderers.clear();for(const s of surfaces)if(s.playerId)s.canvas.remove();}
 };
}
