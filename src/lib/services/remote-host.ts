import type { LanRoom, RoomEvent } from './lan-room.svelte.ts';
import type { ControllerMessage } from './controller-input.ts';
import { createRemoteInputReceiver } from './remote-input.ts';
import { peerConfig, preferRealtimeCodecs, tuneSender, VIDEO_BITRATE, STREAM_FPS, INPUT_CHANNEL_OPTIONS, optimizeRealtimeSdp } from './remote-media.ts';
type Signal=NonNullable<RoomEvent['signal']>;
export function createRemoteHost(room:LanRoom,media:(player:number)=>MediaStream,receive:(player:number,message:ControllerMessage)=>void,pointer:(player:number,x:number,y:number)=>void,viewport:(player:number,width:number,height:number)=>void){
 const peers=new Map<number,{pc:RTCPeerConnection;generation:number;receiver:ReturnType<typeof createRemoteInputReceiver>;dispose:()=>void}>();let disposed=false;
 function remove(id:number){const peer=peers.get(id);if(!peer)return;peers.delete(id);peer.dispose();room.setPeer(id,'disconnected');}
 function add(id:number,generation:number){
  remove(id);const pc=new RTCPeerConnection(peerConfig),receiver=createRemoteInputReceiver(message=>receive(id,message));
  let closed=false,queue=Promise.resolve(),profile=0,slow=0,lastFrames=0,lastEncode=0,viewerReady=false,failureTimer:ReturnType<typeof setTimeout>|undefined;
  const pending:RTCIceCandidateInit[]=[];
  const signal=(signal:Signal)=>room.send({type:'signal',to:id,generation,signal});
  const input=pc.createDataChannel('input',INPUT_CHANNEL_OPTIONS),control=pc.createDataChannel('control',{ordered:true});
  const lower=()=>{if(profile<2){profile++;pc.getSenders().forEach(sender=>void tuneSender(sender,profile));}};
  const expire=()=>room.send({type:'drop-peer',to:id,generation});
  const timer=setInterval(()=>receiver.tick(performance.now()),50);
  const stats=setInterval(()=>{void pc.getStats().then(report=>{if(closed)return;report.forEach(stat=>{if(stat.type==='outbound-rtp'&&stat.kind==='video'){
   const frames=(stat.framesEncoded??0)-lastFrames,encode=(stat.totalEncodeTime??0)-lastEncode;lastFrames=stat.framesEncoded??0;lastEncode=stat.totalEncodeTime??0;
   slow=['bandwidth','cpu'].includes(stat.qualityLimitationReason)||frames>0&&encode/frames>.02?slow+1:0;if(slow>=2){lower();slow=0;}
  }});}).catch(()=>{});},1500);
  const dispose=()=>{closed=true;clearInterval(timer);clearInterval(stats);clearTimeout(failureTimer);receiver.release();pc.close();};
  peers.set(id,{pc,generation,receiver,dispose});room.setPeer(id,'connecting');
  pc.onicecandidate=event=>{if(!closed)signal({type:'ice',candidate:event.candidate?.toJSON()??null});};
  pc.onconnectionstatechange=()=>{
   if(closed)return;
   if(pc.connectionState==='connected'){clearTimeout(failureTimer);failureTimer=undefined;if(viewerReady)room.setPeer(id,'ready');pc.getSenders().forEach(sender=>void tuneSender(sender,profile));}
   if(pc.connectionState==='failed'){receiver.release();room.setPeer(id,'disconnected');expire();}
   if(pc.connectionState==='disconnected'){receiver.release();room.setPeer(id,'connecting');failureTimer??=setTimeout(expire,5000);}
  };
  input.onmessage=event=>{if(typeof event.data!=='string'||event.data.length>2048||!room.room?.match)return;try{receiver.consume(JSON.parse(event.data),performance.now());}catch{/* Ignore malformed controller snapshots. */}};
  const channelClosed=()=>{receiver.release();if(!closed){room.setPeer(id,'disconnected');expire();}};input.onclose=channelClosed;control.onclose=channelClosed;input.onerror=channelClosed;control.onerror=channelClosed;
  control.onmessage=event=>{
   if(typeof event.data!=='string'||event.data.length>1024)return;
   let value;try{value=JSON.parse(event.data);}catch{return;}
   if(value.type==='viewer-ready'){viewerReady=true;room.setPeer(id,'ready');return;}
   if(value.type==='viewport'&&Number.isFinite(value.width)&&Number.isFinite(value.height)&&value.width>=160&&value.height>=160&&value.width<=7680&&value.height<=7680){viewport(id,value.width,value.height);return;}
   if(value.type==='pointer'&&Number.isFinite(value.x)&&Number.isFinite(value.y)&&value.x>=0&&value.x<=1&&value.y>=0&&value.y<=1&&room.room?.match){pointer(id,value.x,value.y);return;}
   if(value.type==='congestion')lower();
  };
  const stream=media(id);
  for(const track of stream.getTracks()){track.contentHint=track.kind==='video'?'motion':'music';pc.addTransceiver(track,{direction:'sendonly',streams:[stream],sendEncodings:[{maxBitrate:track.kind==='video'?VIDEO_BITRATE:64000,...(track.kind==='video'?{maxFramerate:STREAM_FPS}:{})}]});}
  preferRealtimeCodecs(pc);
  void pc.createOffer().then(offer=>pc.setLocalDescription({...offer,sdp:optimizeRealtimeSdp(offer.sdp??'')})).then(()=>{if(!closed)signal({type:'offer',sdp:pc.localDescription!.sdp});}).catch(()=>{room.setPeer(id,'disconnected');expire();});
  return {
   signal(value:Signal){queue=queue.then(async()=>{
    if(closed)return;
    if(value.type==='ice'){if(value.candidate){if(pc.remoteDescription)await pc.addIceCandidate(value.candidate);else pending.push(value.candidate);}return;}
    if(value.type!=='answer')return;
    await pc.setRemoteDescription(value);for(const candidate of pending.splice(0))await pc.addIceCandidate(candidate);pc.getSenders().forEach(sender=>void tuneSender(sender,profile));
   }).catch(()=>{if(!closed){room.setPeer(id,'disconnected');expire();}});}
  };
 }
 const signals=new Map<number,ReturnType<typeof add>>();
 const unsubscribe=room.onEvent(event=>{
  if(disposed)return;
  if(event.type==='peer-joined'&&event.playerId!==undefined&&event.generation!==undefined){if(event.viewport)viewport(event.playerId,event.viewport.width,event.viewport.height);signals.set(event.playerId,add(event.playerId,event.generation));}
  if(event.type==='peer-left'&&event.playerId!==undefined){remove(event.playerId);signals.delete(event.playerId);}
  if(event.type==='signal'&&event.from!==undefined&&event.signal&&peers.get(event.from)?.generation===event.generation)signals.get(event.from)?.signal(event.signal);
  if(event.type==='closed'||event.type==='room-closed'){for(const id of [...peers.keys()])remove(id);signals.clear();}
 });
 return {dispose(){disposed=true;unsubscribe();for(const id of [...peers.keys()])remove(id);signals.clear();}};
}
