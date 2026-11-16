/** One bitmap budget for local rendering and captureStream; device pixel ratio is intentionally ignored. */
export const LANDSCAPE_RESOLUTION={width:960,height:540} as const;
export const CAPTURE_FPS=30;
export function canvasResolution(width:number,height:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new RangeError('Invalid canvas size');
 const portrait=height>width;
 const limit=portrait?{width:540,height:960}:LANDSCAPE_RESOLUTION;
 const scale=Math.min(1,limit.width/width,limit.height/height);
 // Even dimensions suit video encoders. The CSS surface retains the viewport size.
 return {width:Math.max(2,Math.floor(width*scale/2)*2),height:Math.max(2,Math.floor(height*scale/2)*2)};
}
