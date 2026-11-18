import type { LanRoom, RoomEvent } from './lan-room.svelte.ts';
import type { ControllerMessage } from './controller-input.ts';
import { createRemoteInputSender, INPUT_BUFFER_LIMIT } from './remote-input.ts';
import { peerConfig, tuneReceiver, preferRealtimeCodecs, optimizeRealtimeSdp } from './remote-media.ts';
export function createRemoteClient(room:LanRoom,onStream:(stream:MediaStream)=>void,onState:(state:'connecting'|'connected'|'disconnected')=>void){
 const pc=new RTCPeerConnection(peerConfig),sender=createRemoteInputSender(),stream=new MediaStream(),candidates:RTCIceCandidateInit[]=[];
 let input:RTCDataChannel|undefined,control:RTCDataChannel|undefined,closed=false,queue=Promise.resolve(),seqReady=false,ready=false,lastWidth=640,lastHeight=360,viewportDirty=true;
 const sendControl=(value:unknown)=>{if(control?.readyState!=='open'||control.bufferedAmount>=512)return false;control.send(JSON.stringify(value));return true;};
 const flushViewport=()=>{if(viewportDirty&&control?.bufferedAmount===0&&sendControl({type:'viewport',width:lastWidth,height:lastHeight}))viewportDirty=false;};
 const flush=()=>{if(!closed&&input?.readyState==='open'&&input.bufferedAmount<INPUT_BUFFER_LIMIT)input.send(JSON.stringify(sender.snapshot()));};
 const signal=(signal:RoomEvent['signal'])=>room.send({type:'signal',to:0,signal});
 function reportReady(){if(ready&&input?.readyState==='open'&&control?.readyState==='open')sendControl({type:'viewer-ready'});}
 pc.onicecandidate=event=>{if(!closed)signal({type:'ice',candidate:event.candidate?.toJSON()??null});};
 pc.ontrack=event=>{tuneReceiver(event.receiver);if(!stream.getTracks().some(t=>t.id===event.track.id))stream.addTrack(event.track);onStream(stream);};
 pc.onconnectionstatechange=()=>{if(closed)return;if(pc.connectionState==='connected')onState('connected');else if(['failed','closed','disconnected'].includes(pc.connectionState)){sender.clear();flush();onState('disconnected');if(pc.connectionState==='failed')room.leave();}};
 pc.ondatachannel=event=>{
  if(event.channel.label==='input'){input=event.channel;input.onopen=()=>{seqReady=true;flush();reportReady();};input.onclose=()=>{seqReady=false;if(!closed){onState('disconnected');room.leave();}};}
  if(event.channel.label==='control'){control=event.channel;control.onopen=()=>{viewportDirty=true;flushViewport();reportReady();};control.onclose=()=>{if(!closed){onState('disconnected');room.leave();}};}
 };
 const unsubscribe=room.onEvent(event=>{
  if(event.type==='closed'||event.type==='room-closed'){onState('disconnected');dispose();return;}
  if(event.type!=='signal'||!event.signal||event.generation!==room.generation)return;
  const value=event.signal;
  queue=queue.then(async()=>{
   if(closed)return;
   if(value.type==='ice'){if(value.candidate){if(pc.remoteDescription)await pc.addIceCandidate(value.candidate);else candidates.push(value.candidate);}return;}
   if(value.type!=='offer')return;
   await pc.setRemoteDescription(value);for(const candidate of candidates.splice(0))await pc.addIceCandidate(candidate);preferRealtimeCodecs(pc);const answer=await pc.createAnswer();await pc.setLocalDescription({...answer,sdp:optimizeRealtimeSdp(answer.sdp??'')});signal({type:'answer',sdp:pc.localDescription!.sdp});
  }).catch(()=>{if(!closed){room.fail('영상 연결을 구성하지 못했습니다');onState('disconnected');room.leave();}});
 });
 const heartbeat=setInterval(()=>{flush();flushViewport();},40);
 let previousDelay=0,previousEmitted=0,slow=0;
 const stats=setInterval(()=>{void pc.getStats().then(report=>{if(closed)return;report.forEach(stat=>{if(stat.type==='inbound-rtp'&&stat.kind==='video'){
  const count=(stat.jitterBufferEmittedCount??0)-previousEmitted,delay=(stat.jitterBufferDelay??0)-previousDelay;previousEmitted=stat.jitterBufferEmittedCount??0;previousDelay=stat.jitterBufferDelay??0;
  slow=count>0&&delay/count>.12?slow+1:0;if(slow>=2){sendControl({type:'congestion'});slow=0;}
 }});}).catch(()=>{});},1500);
 function dispose(){if(closed)return;closed=true;clearInterval(heartbeat);clearInterval(stats);sender.clear();unsubscribe();pc.close();stream.getTracks().forEach(t=>t.stop());}
 return {
  get connected(){return seqReady&&pc.connectionState==='connected';},
  send(message:ControllerMessage){if(!room.room?.match)return;sender.consume(message);flush();},
  pointer(x:number,y:number){sendControl({type:'pointer',x,y});},
  viewport(width:number,height:number){if(!Number.isFinite(width)||!Number.isFinite(height))return;const w=Math.max(160,Math.min(7680,Math.round(width))),h=Math.max(160,Math.min(7680,Math.round(height)));if(w!==lastWidth||h!==lastHeight){lastWidth=w;lastHeight=h;viewportDirty=true;}flushViewport();},
  ready(){ready=true;reportReady();},
  dispose
 };
}
