/** Local bitmap budget; DPR affects integer presentation, never the cap. */
export const LANDSCAPE_RESOLUTION={width:960,height:540} as const;
export const CAPTURE_FPS=30;
export function canvasResolution(width:number,height:number,pixelRatio=1){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new RangeError('Invalid canvas size');
 const ratio=Number.isFinite(pixelRatio)&&pixelRatio>0?pixelRatio:1;
 const physicalWidth=Math.floor(width*ratio),physicalHeight=Math.floor(height*ratio);
 const limit=height>width?{width:LANDSCAPE_RESOLUTION.height,height:LANDSCAPE_RESOLUTION.width}:LANDSCAPE_RESOLUTION;
 const divisor=Math.max(1,Math.ceil(ratio),Math.ceil(Math.max(physicalWidth/limit.width,physicalHeight/limit.height)));
 return {width:Math.max(2,Math.floor(physicalWidth/divisor/2)*2),height:Math.max(2,Math.floor(physicalHeight/divisor/2)*2)};
}

/** Expand each source pixel into an integer square of physical display pixels. */
export function canvasPresentation(viewWidth:number,viewHeight:number,pixelRatio:number,bitmap:{width:number;height:number},origin={x:0,y:0}){
 const ratio=Number.isFinite(pixelRatio)&&pixelRatio>0?pixelRatio:1;
 const availableWidth=Math.floor(viewWidth*ratio),availableHeight=Math.floor(viewHeight*ratio);
 const scale=Math.max(1,Math.floor(Math.min(availableWidth/bitmap.width,availableHeight/bitmap.height)));
 return {width:bitmap.width*scale/ratio,height:bitmap.height*scale/ratio,left:(Math.round(origin.x*ratio+(availableWidth-bitmap.width*scale)/2)-origin.x*ratio)/ratio,top:(Math.round(origin.y*ratio+(availableHeight-bitmap.height*scale)/2)-origin.y*ratio)/ratio,scale};
}

/** Local versus uses the same budget and pixel alignment as single-player. */
export const duelResolution=canvasResolution;

/** Keep the DOM surface small; composite it at an integer device-pixel scale.
 * A transform avoids CSS layout's 1/64px rounding at fractional display scales.
 */
export function presentCanvas(canvas:HTMLCanvasElement,rect:{x:number;y:number;width:number;height:number},pixelRatio:number,bitmap:{width:number;height:number}){
 const ratio=Number.isFinite(pixelRatio)&&pixelRatio>0?pixelRatio:1;
 const display=canvasPresentation(rect.width,rect.height,ratio,bitmap,rect);
 Object.assign(canvas.style,{width:`${bitmap.width}px`,height:`${bitmap.height}px`,left:'0px',top:'0px',transformOrigin:'0 0',transform:`translate(${display.left}px, ${display.top}px) scale(${display.scale/ratio})`});
 return display;
}
