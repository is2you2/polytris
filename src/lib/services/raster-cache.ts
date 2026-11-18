type Surface=OffscreenCanvas|HTMLCanvasElement;
type Raster={surface:Surface;ctx:CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D};
function createSurface(width:number,height:number):Raster|null{
 if(typeof OffscreenCanvas!=='undefined'){
  try{const surface=new OffscreenCanvas(width,height),ctx=surface.getContext('2d');if(ctx)return {surface,ctx};}catch{}
 }
 if(typeof document!=='undefined'){
  const surface=document.createElement('canvas');surface.width=width;surface.height=height;const ctx=surface.getContext('2d');if(ctx)return {surface,ctx};
 }
 return null;
}
/** Bounded shared bitmap cache. Keys describe content, never screen coordinates. */
export function createRasterCache(maxBytes=8*1024*1024,factory=createSurface){
 const entries=new Map<string,{raster:Raster;bytes:number}>();let bytes=0;
 function remove(key:string){const entry=entries.get(key);if(!entry)return;entries.delete(key);bytes-=entry.bytes;entry.raster.surface.width=0;entry.raster.surface.height=0;}
 return {
  draw(ctx:CanvasRenderingContext2D,key:string,width:number,height:number,paint:(ctx:CanvasRenderingContext2D)=>void,x=0,y=0){
   const w=Math.ceil(width),h=Math.ceil(height),cost=w*h*4;
   if(!Number.isFinite(cost)||w<1||h<1||cost>maxBytes)return false;
   const id=`${key}:${w}x${h}`;let entry=entries.get(id);
   if(entry){entries.delete(id);entries.set(id,entry);}
   else{
    try{
     const raster=factory(w,h);if(!raster||raster.ctx===ctx)return false;
     raster.ctx.imageSmoothingEnabled=false;paint(raster.ctx as CanvasRenderingContext2D);
     while(entries.size&&(bytes+cost>maxBytes||entries.size>=32))remove(entries.keys().next().value!);
     entry={raster,bytes:cost};entries.set(id,entry);bytes+=cost;
    }catch{return false;}
   }
   ctx.drawImage(entry.raster.surface,Math.round(x),Math.round(y));return true;
  },
  clear(){for(const key of entries.keys())remove(key);},
  get bytes(){return bytes;},get size(){return entries.size;}
 };
}
export const arenaRasterCache=createRasterCache();
const boardIds=new WeakMap<object,number>();let nextBoard=0;
export function boardRasterId(board:object){let id=boardIds.get(board);if(id===undefined){id=++nextBoard;boardIds.set(board,id);}return id;}
