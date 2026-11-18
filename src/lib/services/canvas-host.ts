import { canvasResolution, CAPTURE_FPS } from './canvas-resolution.ts';
import { renderArena, type CanvasView } from './canvas-renderer.ts';
import type { ArenaLayout } from './canvas-layout.ts';
export type PlayerSurface = { playerId:number; canvas:HTMLCanvasElement; width:number; height:number; renderWidth:number;renderHeight:number;scale:number;offsetX:number;offsetY:number; layout:ArenaLayout|null };
/** Host owns every surface. Hidden participant surfaces still render in the same RAF. */
export function createCanvasHost(local:HTMLCanvasElement,container:HTMLElement,playerCount:number,resolution=canvasResolution){
 if(!Number.isInteger(playerCount)||playerCount<1||playerCount>4)throw new RangeError('Player count must be between 1 and 4');
 const streams=new Map<number,MediaStream>();
 let disposed=false;
 const surfaces:PlayerSurface[]=Array.from({length:playerCount},(_,playerId)=>{
  const canvas=playerId===0?local:document.createElement('canvas');
  canvas.dataset.playerId=String(playerId);
  if(playerId){canvas.className='participant-surface';canvas.setAttribute('aria-hidden','true');container.append(canvas);}
  return {playerId,canvas,width:960,height:540,renderWidth:960,renderHeight:540,scale:1,offsetX:0,offsetY:0,layout:null};
 });
 function get(playerId:number){if(disposed)throw new Error('Canvas host is disposed');const surface=surfaces[playerId];if(!surface)throw new RangeError('Unknown player');return surface;}
 function syncElementSize(surface:PlayerSurface){
  surface.canvas.style.width=`${surface.width}px`;surface.canvas.style.height=`${surface.height}px`;
 }
 function resize(playerId:number,width:number,height:number,_ratio=1){
  const surface=get(playerId);const size=resolution(width,height,_ratio);surface.width=size.width;surface.height=size.height;
  surface.renderWidth=size.width;surface.renderHeight=size.height;surface.scale=1;surface.offsetX=0;surface.offsetY=0;
  const w=size.width,h=size.height;
  if(surface.canvas.width!==w||surface.canvas.height!==h){surface.canvas.width=w;surface.canvas.height=h;}
  syncElementSize(surface);
 }
 surfaces.forEach(surface=>resize(surface.playerId,960,540));
 return {
  surfaces,
  resize,
  /** Encode the displayed source size without making the retro HUD fonts smaller. */
  resizeOriginal(playerId:number,width:number,height:number){
   resize(playerId,width,height);const s=get(playerId);
   s.width=Math.max(2,Math.floor(width/2)*2);s.height=Math.max(2,Math.floor(height/2)*2);
   s.scale=Math.max(1,Math.floor(Math.min(s.width/s.renderWidth,s.height/s.renderHeight)));s.offsetX=Math.round((s.width-s.renderWidth*s.scale)/2);s.offsetY=Math.round((s.height-s.renderHeight*s.scale)/2);
   if(s.canvas.width!==s.width)s.canvas.width=s.width;if(s.canvas.height!==s.height)s.canvas.height=s.height;syncElementSize(s);
  },
  render(view:(playerId:number)=>CanvasView,players?:readonly number[]){
   if(disposed)return;
   for(const s of surfaces){if(players&&!players.includes(s.playerId))continue;const ctx=s.canvas.getContext('2d');if(!ctx)throw new Error('Canvas 2D is unavailable');ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#100d1c';ctx.fillRect(0,0,s.width,s.height);ctx.imageSmoothingEnabled=false;ctx.setTransform(s.scale,0,0,s.scale,s.offsetX,s.offsetY);s.layout=renderArena(ctx,s.renderWidth,s.renderHeight,view(s.playerId));}
  },
  capture(playerId:number,fps=CAPTURE_FPS){
   const s=get(playerId);if(!streams.has(playerId)){if(typeof s.canvas.captureStream!=='function')throw new Error('Canvas streaming is unavailable');streams.set(playerId,s.canvas.captureStream(fps));}return streams.get(playerId)!;
  },
  dispose(){if(disposed)return;disposed=true;for(const stream of streams.values())stream.getTracks().forEach(track=>track.stop());streams.clear();for(const s of surfaces)if(s.playerId)s.canvas.remove();}
 };
}
