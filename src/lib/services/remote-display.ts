/** The display owns at most one decoded frame. New arrivals replace and close it. */
export type DecodedFrame={timestamp:number;displayWidth:number;displayHeight:number;close():void};
export function createLatestFrame<T extends DecodedFrame>(maxAgeMs=100){
 let latest:{frame:T;arrived:number}|null=null,lastTimestamp=-Infinity;
 return {
  push(frame:T,now:number){if(!Number.isFinite(frame.timestamp)||frame.timestamp<=lastTimestamp){frame.close();return false;}lastTimestamp=frame.timestamp;latest?.frame.close();latest={frame,arrived:now};return true;},
  take(now:number){const item=latest;latest=null;if(!item)return null;if(now-item.arrived>maxAgeMs){item.frame.close();return null;}return item.frame;},
  clear(){latest?.frame.close();latest=null;lastTimestamp=-Infinity;}
 };
}
type Processor={readable:ReadableStream<VideoFrame>};
type ProcessorConstructor=new(options:{track:MediaStreamTrack;maxBufferSize:number})=>Processor;
export type DisplayPath='processor'|'video-callback';
/** Canvas is the only visible surface. Audio has an independent playback path. */
export function createRemoteDisplay(canvas:HTMLCanvasElement,onFrame:()=>void,onError:(message:string)=>void){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('Canvas 2D is unavailable');
 const latest=createLatestFrame<VideoFrame>();let generation=0,raf=0,reader:ReadableStreamDefaultReader<VideoFrame>|undefined,track:MediaStreamTrack|undefined;
 let decoder:HTMLVideoElement|undefined,callback=0,ready=false,path:DisplayPath='video-callback';
 function notify(){if(!ready){ready=true;onFrame();}}
 function paint(source:CanvasImageSource,width:number,height:number){
  if(!width||!height)return;
  if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
  ctx!.imageSmoothingEnabled=false;ctx!.drawImage(source,0,0,width,height);notify();
 }
 function cleanup(){
  generation++;cancelAnimationFrame(raf);raf=0;latest.clear();const old=reader;reader=undefined;if(old)void old.cancel().catch(()=>{});
  if(decoder){if(callback&&decoder.cancelVideoFrameCallback)decoder.cancelVideoFrameCallback(callback);decoder.pause();decoder.srcObject=null;decoder=undefined;}callback=0;ready=false;track=undefined;
 }
 function fallback(videoTrack:MediaStreamTrack,version:number){
  path='video-callback';canvas.dataset.displayPath=path;
  const video=document.createElement('video');decoder=video;video.autoplay=true;video.muted=true;video.playsInline=true;video.srcObject=new MediaStream([videoTrack]);
  function draw(){if(version!==generation)return;if(video.readyState>=2)paint(video,video.videoWidth,video.videoHeight);}
  if(typeof video.requestVideoFrameCallback==='function'){
   const frame=()=>{if(version!==generation)return;draw();callback=video.requestVideoFrameCallback(frame);};callback=video.requestVideoFrameCallback(frame);
  }else{let last=-1;const loop=()=>{if(version!==generation)return;if(video.currentTime!==last){last=video.currentTime;draw();}raf=requestAnimationFrame(loop);};raf=requestAnimationFrame(loop);}
  void video.play().catch(()=>{if(version===generation)onError('영상 재생을 시작하지 못했습니다. 다시 연결해주세요.');});
 }
 return {
  attach(videoTrack:MediaStreamTrack){
   if(track===videoTrack)return;cleanup();track=videoTrack;const version=generation;
   const Processor=(globalThis as typeof globalThis&{MediaStreamTrackProcessor?:ProcessorConstructor}).MediaStreamTrackProcessor;
   if(!Processor){fallback(videoTrack,version);return;}
   try{reader=new Processor({track:videoTrack,maxBufferSize:1}).readable.getReader();}
   catch{fallback(videoTrack,version);return;}
   path='processor';canvas.dataset.displayPath=path;const current=reader;
   void (async()=>{try{while(version===generation){const {value,done}=await current.read();if(done)break;if(version!==generation){value.close();break;}latest.push(value,performance.now());}}catch{if(version===generation){cleanup();track=videoTrack;fallback(videoTrack,generation);}}finally{current.releaseLock();}})();
   const draw=(now:number)=>{if(version!==generation)return;const frame=latest.take(now);if(frame){try{paint(frame,frame.displayWidth,frame.displayHeight);}finally{frame.close();}}raf=requestAnimationFrame(draw);};raf=requestAnimationFrame(draw);
  },
  get path(){return path;},
  clear(){cleanup();ctx!.fillStyle='#100d1c';ctx!.fillRect(0,0,canvas.width,canvas.height);},
  dispose:cleanup
 };
}
