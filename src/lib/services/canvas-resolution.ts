/** One bitmap budget for local rendering and captureStream; device pixel ratio is intentionally ignored. */
export const LANDSCAPE_RESOLUTION={width:960,height:540} as const;
export const CAPTURE_FPS=30;
export function canvasResolution(width:number,height:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new RangeError('Invalid canvas size');
 const portrait=height>width;
 const limit=portrait?{width:540,height:960}:LANDSCAPE_RESOLUTION;
 const divisor=Math.max(1,Math.ceil(Math.max(width/limit.width,height/limit.height)));
 // Choose an integer reduction first; display scaling can then keep pixels uniform.
 return {width:Math.max(2,Math.floor(width/divisor/2)*2),height:Math.max(2,Math.floor(height/divisor/2)*2)};
}

/** Expand each source pixel into an integer square of physical display pixels. */
export function canvasPresentation(viewWidth:number,viewHeight:number,pixelRatio:number,bitmap:{width:number;height:number}){
 const ratio=Number.isFinite(pixelRatio)&&pixelRatio>0?pixelRatio:1;
 const availableWidth=Math.floor(viewWidth*ratio),availableHeight=Math.floor(viewHeight*ratio);
 const scale=Math.max(1,Math.floor(Math.min(availableWidth/bitmap.width,availableHeight/bitmap.height)));
 return {width:bitmap.width*scale/ratio,height:bitmap.height*scale/ratio,left:Math.floor((availableWidth-bitmap.width*scale)/2)/ratio,top:Math.floor((availableHeight-bitmap.height*scale)/2)/ratio,scale};
}

/** Two simultaneous boards need more logical UI space on small desktop windows. */
export function duelResolution(width:number,height:number){
 if(height>=width)return canvasResolution(width,height);
 const scale=Math.min(1,960/width,540/height);
 return {width:Math.max(2,Math.floor(width*scale/2)*2),height:Math.max(2,Math.floor(height*scale/2)*2)};
}
