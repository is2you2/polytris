import test from 'node:test';import assert from 'node:assert/strict';
function animationFrames(){let serial=0;const callbacks=new Map();return {request:fn=>{callbacks.set(++serial,fn);return serial;},cancel:id=>callbacks.delete(id),tick(now){const batch=[...callbacks.values()];callbacks.clear();batch.forEach(fn=>fn(now));},get size(){return callbacks.size;}};}
test('receiver drains frames independently of RAF, replaces stale frames, and closes retained frames on disposal',async()=>{
 const {createRemoteDisplay}=await import('../src/lib/services/remote-display.ts');const keys=['MediaStreamTrackProcessor','requestAnimationFrame','cancelAnimationFrame','setTimeout'],saved=Object.fromEntries(keys.map(k=>[k,globalThis[k]])),raf=animationFrames();
 let push;globalThis.requestAnimationFrame=raf.request;globalThis.cancelAnimationFrame=raf.cancel;globalThis.setTimeout=()=>{throw Error('No display timers');};
 const track={kind:'video'};globalThis.MediaStreamTrackProcessor=class{constructor(options){assert.deepEqual(options,{track,maxBufferSize:1});let done=false;this.readable={getReader:()=>({read:()=>done?Promise.resolve({done:true}):new Promise(resolve=>push=resolve),cancel:()=>{done=true;push?.({done:true});return Promise.resolve();},releaseLock(){}})};}};
 const draws=[],canvas={width:640,height:360,dataset:{},getContext:()=>({drawImage:frame=>draws.push(frame)})},frames=Array.from({length:5},()=>({displayWidth:640,displayHeight:360,closed:0,close(){this.closed++;}}));let display;
 async function deliver(frame){push({done:false,value:frame});await Promise.resolve();}
 try{display=createRemoteDisplay(canvas,()=>{},()=>{});display.attach(track);await deliver(frames[0]);await deliver(frames[1]);assert.equal(frames[0].closed,1);assert.equal(draws.length,0);raf.tick(0);assert.equal(draws[0],frames[1]);assert.equal(frames[1].closed,1);
  await deliver(frames[2]);await deliver(frames[3]);assert.equal(frames[2].closed,1);raf.tick(34);assert.equal(draws[1],frames[3]);assert.equal(frames[3].closed,1);
  await deliver(frames[4]);display.dispose();assert.equal(frames[4].closed,1);assert.equal(raf.size,0);raf.tick(80);assert.equal(draws.length,2);
 }finally{display?.dispose();for(const key of keys){if(saved[key]===undefined)delete globalThis[key];else globalThis[key]=saved[key];}}
});
test('fallback marks new video frames and presents them on RAF, cancelling both callbacks on disposal',async()=>{
 const {createRemoteDisplay}=await import('../src/lib/services/remote-display.ts');const keys=['document','MediaStream','MediaStreamTrackProcessor','requestAnimationFrame','cancelAnimationFrame'],saved=Object.fromEntries(keys.map(k=>[k,globalThis[k]])),raf=animationFrames();let fresh,cancelled=0,drawn=0;
 const video={paused:false,readyState:2,HAVE_CURRENT_DATA:2,videoWidth:640,videoHeight:360,requestVideoFrameCallback(fn){fresh=fn;return 7;},cancelVideoFrameCallback(id){assert.equal(id,7);cancelled++;},pause(){this.paused=true;}};
 globalThis.document={createElement:()=>video};globalThis.MediaStream=class{};globalThis.MediaStreamTrackProcessor=undefined;globalThis.requestAnimationFrame=raf.request;globalThis.cancelAnimationFrame=raf.cancel;let display;
 try{display=createRemoteDisplay({width:640,height:360,dataset:{},getContext:()=>({drawImage(){drawn++;}})},()=>{},()=>{});display.attach({kind:'video'});video.onplaying();assert.equal(display.path,'video-frame');assert.equal(drawn,0);raf.tick(0);assert.equal(drawn,1);raf.tick(34);assert.equal(drawn,1);fresh();raf.tick(68);assert.equal(drawn,2);display.dispose();assert.equal(cancelled,1);assert.equal(raf.size,0);}
 finally{display?.dispose();for(const key of keys){if(saved[key]===undefined)delete globalThis[key];else globalThis[key]=saved[key];}}
});

test('receiver resize restores the current image synchronously without keeping a decoded frame',async()=>{
 const {createRemoteDisplay}=await import('../src/lib/services/remote-display.ts');const saved=globalThis.document,savedCancel=globalThis.cancelAnimationFrame,operations=[];globalThis.cancelAnimationFrame=()=>{};
 const scratch={width:0,height:0,getContext:()=>({drawImage:source=>operations.push(['copy',source])})};globalThis.document={createElement:()=>scratch};
 const canvas={width:640,height:360,dataset:{},getContext:()=>({drawImage:(...args)=>operations.push(['restore',...args])})};let display;
 try{display=createRemoteDisplay(canvas,()=>{},()=>{});display.resize(360,640);assert.equal(canvas.width,360);assert.equal(canvas.height,640);assert.equal(operations[0][0],'copy');assert.equal(operations[0][1],canvas);assert.deepEqual(operations[1],['restore',scratch,0,0,360,640]);assert.equal(scratch.width,0);assert.equal(scratch.height,0);display.resize(360,640);assert.equal(operations.length,2);}
 finally{display?.dispose();if(saved===undefined)delete globalThis.document;else globalThis.document=saved;if(savedCancel===undefined)delete globalThis.cancelAnimationFrame;else globalThis.cancelAnimationFrame=savedCancel;}
});
