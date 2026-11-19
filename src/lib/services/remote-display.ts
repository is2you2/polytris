import { createFrameRateLimit } from './frame-rate.ts';
import { STREAM_FPS } from './remote-media.ts';
/** Drain decoded frames continuously; RAF presents only the latest frame, never a FIFO. */
type Processor={readable:ReadableStream<VideoFrame>};
type ProcessorConstructor=new(options:{track:MediaStreamTrack;maxBufferSize:number})=>Processor;
export type DisplayPath='processor'|'video-frame'|'video-raf';
/** Canvas is the only visible surface. Audio has an independent playback path. */
export function createRemoteDisplay(canvas:HTMLCanvasElement,onFrame:()=>void,onError:(message:string)=>void){
 const ctx=canvas.getContext('2d',{alpha:false,desynchronized:true});if(!ctx)throw new Error('Canvas 2D is unavailable');
 ctx.imageSmoothingEnabled=false;
 const frameLimit=createFrameRateLimit(STREAM_FPS);
 let generation=0,raf=0,reader:ReadableStreamDefaultReader<VideoFrame>|undefined,track:MediaStreamTrack|undefined;
 let latest:VideoFrame|null=null;
 let videoCallback=0;
 let decoder:HTMLVideoElement|undefined,ready=false,path:DisplayPath='video-raf';
 function notify(){if(!ready){ready=true;onFrame();}}
 function paint(source:CanvasImageSource,width:number,height:number,now:number){
  // Native capture and the real RTP sender already cap new video frames at 30fps.
  // A second per-frame deadline here can postpone an early frame by another RAF.
  if(!width||!height||path==='video-raf'&&!frameLimit.accept(now))return false;
  ctx!.imageSmoothingEnabled=false;
  ctx!.drawImage(source,0,0,canvas.width,canvas.height);notify();return true;
 }
 function cleanup(){
  latest?.close();latest=null;frameLimit.reset();generation++;cancelAnimationFrame(raf);raf=0;const old=reader;reader=undefined;if(old)void old.cancel().catch(()=>{});
  if(decoder){if(videoCallback&&decoder.cancelVideoFrameCallback)decoder.cancelVideoFrameCallback(videoCallback);videoCallback=0;decoder.pause();decoder.srcObject=null;decoder=undefined;}ready=false;track=undefined;
 }
 function fallback(videoTrack:MediaStreamTrack,version:number){
  const video=document.createElement('video');decoder=video;video.srcObject=new MediaStream([videoTrack]);video.muted=true;video.playsInline=true;
  const callbacks=typeof video.requestVideoFrameCallback==='function';let dirty=true;
  path=callbacks?'video-frame':'video-raf';canvas.dataset.displayPath=path;
  const fresh=()=>{if(version!==generation)return;dirty=true;videoCallback=video.requestVideoFrameCallback(fresh);};
  const loop=(now:number)=>{
   if(version!==generation)return;
   if(!video.paused&&video.readyState>=video.HAVE_CURRENT_DATA&&(!callbacks||dirty)&&paint(video,video.videoWidth,video.videoHeight,now))dirty=false;
   raf=requestAnimationFrame(loop);
  };
  video.onplaying=()=>{if(version!==generation)return;dirty=true;if(callbacks){if(videoCallback)video.cancelVideoFrameCallback?.(videoCallback);videoCallback=video.requestVideoFrameCallback(fresh);}};
  video.onloadedmetadata=()=>{void video.play().catch(()=>{if(version===generation)onError('영상 재생을 시작하지 못했습니다. 다시 연결해주세요.');});};
  raf=requestAnimationFrame(loop);
 }
 return {
  attach(videoTrack:MediaStreamTrack){
   if(track===videoTrack)return;cleanup();track=videoTrack;const version=generation;
   const Processor=(globalThis as typeof globalThis&{MediaStreamTrackProcessor?:ProcessorConstructor}).MediaStreamTrackProcessor;
   if(!Processor){fallback(videoTrack,version);return;}
   try{reader=new Processor({track:videoTrack,maxBufferSize:1}).readable.getReader();}
   catch{fallback(videoTrack,version);return;}
   path='processor';canvas.dataset.displayPath=path;const current=reader;
   const draw=(now:number)=>{if(version!==generation)return;const frame=latest;if(frame){try{if(paint(frame,frame.displayWidth,frame.displayHeight,now)){latest=null;frame.close();}}catch{latest=null;frame.close();onError('영상을 표시하지 못했습니다. 다시 연결해주세요.');}}raf=requestAnimationFrame(draw);};
   raf=requestAnimationFrame(draw);
   void (async()=>{try{while(version===generation){const {value,done}=await current.read();if(done)break;if(version!==generation){value.close();break;}latest?.close();latest=value;}}catch{if(version===generation){cleanup();track=videoTrack;fallback(videoTrack,generation);}}finally{current.releaseLock();}})();

  },
  resize(width:number,height:number){
   if(canvas.width===width&&canvas.height===height)return;
   // Repaint synchronously; retain no decoded frames or resize-time frame queue.
   const previous=document.createElement('canvas');previous.width=canvas.width;previous.height=canvas.height;
   const pen=previous.getContext('2d');if(pen&&canvas.width&&canvas.height)pen.drawImage(canvas,0,0);
   canvas.width=width;canvas.height=height;ctx!.imageSmoothingEnabled=false;
   if(pen)ctx!.drawImage(previous,0,0,width,height);
   previous.width=0;previous.height=0;
  },
  get path(){return path;},
  clear(){cleanup();ctx!.fillStyle='#100d1c';ctx!.fillRect(0,0,canvas.width,canvas.height);},
  dispose:cleanup
 };
}
