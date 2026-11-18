/** The display owns at most one decoded frame. New arrivals replace and close it. */
export type DecodedFrame={timestamp:number;displayWidth:number;displayHeight:number;close():void};
/** Reference policy: keep the latest arrival, with no timestamp or age-based filtering. */
export function createLatestFrame<T extends DecodedFrame>(){
 let latest:T|null=null;
 return {
  push(frame:T){latest?.close();latest=frame;},
  take(){const frame=latest;latest=null;return frame;},
  clear(){latest?.close();latest=null;}
 };
}
type Processor={readable:ReadableStream<VideoFrame>};
type ProcessorConstructor=new(options:{track:MediaStreamTrack})=>Processor;
export type DisplayPath='processor'|'video-raf';
/** Canvas is the only visible surface. Audio has an independent playback path. */
export function createRemoteDisplay(canvas:HTMLCanvasElement,onFrame:()=>void,onError:(message:string)=>void){
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas 2D is unavailable');
 const latest=createLatestFrame<VideoFrame>();let generation=0,raf=0,reader:ReadableStreamDefaultReader<VideoFrame>|undefined,track:MediaStreamTrack|undefined;
 let decoder:HTMLVideoElement|undefined,ready=false,path:DisplayPath='video-raf';
 function notify(){if(!ready){ready=true;onFrame();}}
 function paint(source:CanvasImageSource,width:number,height:number){
  if(!width||!height)return;
  ctx!.drawImage(source,0,0,canvas.width,canvas.height);notify();
 }
 function cleanup(){
  generation++;cancelAnimationFrame(raf);raf=0;latest.clear();const old=reader;reader=undefined;if(old)void old.cancel().catch(()=>{});
  if(decoder){decoder.pause();decoder.srcObject=null;decoder=undefined;}ready=false;track=undefined;
 }
 function fallback(videoTrack:MediaStreamTrack,version:number){
  path='video-raf';canvas.dataset.displayPath=path;
  const video=document.createElement('video');decoder=video;video.srcObject=new MediaStream([videoTrack]);video.muted=true;video.playsInline=true;
  const loop=()=>{if(version!==generation||video.paused)return;if(video.readyState>=video.HAVE_CURRENT_DATA)paint(video,video.videoWidth,video.videoHeight);raf=requestAnimationFrame(loop);};
  video.onplaying=()=>{raf=requestAnimationFrame(loop);};
  video.onloadedmetadata=()=>{void video.play().catch(()=>{if(version===generation)onError('영상 재생을 시작하지 못했습니다. 다시 연결해주세요.');});};
  raf=requestAnimationFrame(loop);
 }
 return {
  attach(videoTrack:MediaStreamTrack){
   if(track===videoTrack)return;cleanup();track=videoTrack;const version=generation;
   const Processor=(globalThis as typeof globalThis&{MediaStreamTrackProcessor?:ProcessorConstructor}).MediaStreamTrackProcessor;
   if(!Processor){fallback(videoTrack,version);return;}
   try{reader=new Processor({track:videoTrack}).readable.getReader();}
   catch{fallback(videoTrack,version);return;}
   path='processor';canvas.dataset.displayPath=path;const current=reader;
   void (async()=>{try{while(version===generation){const {value,done}=await current.read();if(done)break;if(version!==generation){value.close();break;}latest.push(value);}}catch{if(version===generation){cleanup();track=videoTrack;fallback(videoTrack,generation);}}finally{current.releaseLock();}})();
   const draw=()=>{if(version!==generation)return;const frame=latest.take();if(frame){try{paint(frame,frame.displayWidth,frame.displayHeight);}finally{frame.close();}}raf=requestAnimationFrame(draw);};raf=requestAnimationFrame(draw);
  },
  get path(){return path;},
  clear(){cleanup();ctx!.fillStyle='#100d1c';ctx!.fillRect(0,0,canvas.width,canvas.height);},
  dispose:cleanup
 };
}
