/** Canvas 2D has no standard switch for vector/text antialiasing. Rasterize explicitly. */
const textCache=new Map<string,{canvas:OffscreenCanvas|HTMLCanvasElement;left:number;top:number;width:number;inkTop:number;inkBottom:number}>();
let rasterUnavailable=false;
const unreadableGlyphs=new Set<string>();
/** Returns whether pixel rasterization succeeded; callers with DOM text can keep that fallback visible. */
export function pixelText(ctx:CanvasRenderingContext2D,value:string,x:number,y:number):boolean{
 const native=()=>{ctx.fillText(value,Math.round(x),Math.round(y));return false;};
 if(rasterUnavailable)return native();
 if(typeof document==='undefined'&&typeof OffscreenCanvas==='undefined')return native();
 try{
 const key=JSON.stringify([ctx.font,ctx.fillStyle,ctx.textBaseline,ctx.letterSpacing,value]);
 if(unreadableGlyphs.has(key))return native();
 let glyph=textCache.get(key);
 if(!glyph){
  const canvas=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
  const pen=canvas.getContext('2d',{willReadFrequently:true}) as CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D|null;
  if(!pen){rasterUnavailable=true;return native();}
  pen.font=ctx.font;pen.textAlign='left';pen.textBaseline=ctx.textBaseline;pen.letterSpacing=ctx.letterSpacing??'0px';
  const metrics=pen.measureText(value);
  if(![metrics.actualBoundingBoxLeft,metrics.actualBoundingBoxRight,metrics.actualBoundingBoxAscent,metrics.actualBoundingBoxDescent,metrics.width].every(Number.isFinite)){rasterUnavailable=true;return native();}
  const left=Math.ceil(metrics.actualBoundingBoxLeft)+1,top=Math.ceil(metrics.actualBoundingBoxAscent)+1;
  canvas.width=Math.max(1,Math.ceil(metrics.actualBoundingBoxLeft+metrics.actualBoundingBoxRight)+2);
  canvas.height=Math.max(1,Math.ceil(metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent)+2);
  pen.font=ctx.font;pen.textAlign='left';pen.textBaseline=ctx.textBaseline;pen.letterSpacing=ctx.letterSpacing??'0px';pen.fillStyle=ctx.fillStyle;pen.fillText(value,left,top);
  const pixels=pen.getImageData(0,0,canvas.width,canvas.height);
  let inkTop=canvas.height,inkBottom=-1;
  for(let i=3;i<pixels.data.length;i+=4){
   pixels.data[i]=pixels.data[i]>=128?255:0;
   if(pixels.data[i]){const row=Math.floor((i-3)/4/canvas.width);inkTop=Math.min(inkTop,row);inkBottom=Math.max(inkBottom,row);}
  }
  if(inkBottom<0&&value.trim()){
   if(unreadableGlyphs.size>=256)unreadableGlyphs.delete(unreadableGlyphs.values().next().value!);
   unreadableGlyphs.add(key);return native();
  }
  if(inkBottom<0){inkTop=0;inkBottom=0;}
  pen.putImageData(pixels,0,0);
  glyph={canvas,left,top,width:metrics.width,inkTop,inkBottom};
  if(textCache.size>=256)textCache.delete(textCache.keys().next().value!);
  textCache.set(key,glyph);
 }
 const align=ctx.textAlign==='center'?glyph.width/2:ctx.textAlign==='right'||ctx.textAlign==='end'?glyph.width:0;
 // Anchor top/middle/bottom to the measured ink, rather than the font's em box.
 // Some fallback fonts extend above a `top` baseline and would otherwise be clipped.
 const offset=ctx.textBaseline==='top'?glyph.inkTop:ctx.textBaseline==='middle'?(glyph.inkTop+glyph.inkBottom)/2:ctx.textBaseline==='bottom'?glyph.inkBottom:glyph.top;
 ctx.imageSmoothingEnabled=false;ctx.drawImage(glyph.canvas,Math.round(x-align-glyph.left),Math.round(y-offset));
 return true;
 }catch{rasterUnavailable=true;return native();}
}
export type PixelPoint={x:number;y:number};
/** Scanline fill produces binary pixel edges, even for a smoothly rotating shape. */
export function pixelPolygon(ctx:CanvasRenderingContext2D,points:PixelPoint[]){
 if(points.length<3)return;
 const top=Math.floor(Math.min(...points.map(p=>p.y))),bottom=Math.ceil(Math.max(...points.map(p=>p.y)));
 for(let y=top;y<bottom;y++){
  const scan=y+.5,crossings:number[]=[];
  for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length];
   if((a.y<=scan&&b.y>scan)||(b.y<=scan&&a.y>scan))crossings.push(a.x+(scan-a.y)*(b.x-a.x)/(b.y-a.y));
  }
  crossings.sort((a,b)=>a-b);
  for(let i=0;i+1<crossings.length;i+=2){const left=Math.ceil(crossings[i]-.5),right=Math.ceil(crossings[i+1]-.5);if(right>left)ctx.fillRect(left,y,right-left,1);}
 }
}
export function pixelEllipse(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number){
 const steps=Math.max(24,Math.ceil(Math.PI*2*Math.max(rx,ry)));
 for(let i=0;i<steps;i++){const angle=i/steps*Math.PI*2;ctx.fillRect(Math.round(x+Math.cos(angle)*rx),Math.round(y+Math.sin(angle)*ry),1,1);}
}
export function pixelLine(ctx:CanvasRenderingContext2D,x0:number,y0:number,x1:number,y1:number){
 let x=Math.round(x0),y=Math.round(y0);const endX=Math.round(x1),endY=Math.round(y1),dx=Math.abs(endX-x),dy=-Math.abs(endY-y),sx=x<endX?1:-1,sy=y<endY?1:-1;let error=dx+dy;
 for(;;){ctx.fillRect(x,y,1,1);if(x===endX&&y===endY)break;const twice=error*2;if(twice>=dy){error+=dy;x+=sx;}if(twice<=dx){error+=dx;y+=sy;}}
}
