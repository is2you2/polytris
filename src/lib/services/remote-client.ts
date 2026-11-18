import type { LanRoom } from './lan-room.svelte.ts';
import type { ControllerMessage } from './controller-input.ts';
import { peerConfig, configureReferenceReceiver, optimizeRealtimeSdp } from './remote-media.ts';
export function createRemoteClient(room:LanRoom,onStream:(stream:MediaStream)=>void,onState:(state:'connecting'|'connected'|'disconnected')=>void){
 const pc=new RTCPeerConnection(peerConfig),stream=new MediaStream(),pending:RTCIceCandidateInit[]=[];
 let input:RTCDataChannel|undefined,closed=false,queue=Promise.resolve(),ready=false,reported=false,lastWidth=640,lastHeight=360;
 // Room metadata uses WS so the WebRTC transport retains the reference's single input channel.
 const control=(value:unknown)=>room.send({type:'remote-control',control:value});
 function reportReady(){if(!reported&&ready&&input?.readyState==='open'&&pc.connectionState==='connected')reported=control({type:'viewer-ready'});}
 pc.onicecandidate=event=>{if(!closed&&event.candidate)room.send({type:'signal',to:0,signal:{type:'ice',candidate:event.candidate.toJSON()}});};
 pc.ontrack=event=>{if(!stream.getTracks().some(track=>track.id===event.track.id))stream.addTrack(event.track);onStream(stream);};
 pc.onconnectionstatechange=()=>{if(closed)return;if(pc.connectionState==='connected'){onState('connected');reportReady();}else if(['disconnected','failed','closed'].includes(pc.connectionState)){onState('disconnected');dispose();room.leave();}};
 pc.ondatachannel=event=>{input=event.channel;input.onopen=()=>{reportReady();};input.onclose=()=>{if(!closed){onState('disconnected');dispose();room.leave();}};};
 configureReferenceReceiver(pc);
 const unsubscribe=room.onEvent(event=>{
  if(event.type==='closed'||event.type==='room-closed'){onState('disconnected');dispose();return;}
  if(event.type==='joined'){pc.setConfiguration({...peerConfig,...room.rtcConfiguration});control({type:'viewport',width:lastWidth,height:lastHeight});reportReady();}
  if(event.type!=='signal'||!event.signal||event.generation!==room.generation)return;
  const value=event.signal;queue=queue.then(async()=>{
   if(closed)return;
   if(value.type==='ice'){if(value.candidate){if(pc.remoteDescription)await pc.addIceCandidate(value.candidate);else pending.push(value.candidate);}return;}
   if(value.type!=='offer')return;
   await pc.setRemoteDescription(value);for(const candidate of pending.splice(0))await pc.addIceCandidate(candidate);
   const answer=await pc.createAnswer();await pc.setLocalDescription({...answer,sdp:optimizeRealtimeSdp(answer.sdp??'')});room.send({type:'signal',to:0,signal:{type:'answer',sdp:pc.localDescription!.sdp}});
  }).catch(()=>{if(!closed){room.fail('영상 연결을 구성하지 못했습니다');onState('disconnected');dispose();room.leave();}});
 });
 function dispose(){if(closed)return;closed=true;unsubscribe();pc.close();stream.getTracks().forEach(track=>track.stop());}
 return {
  get connected(){return input?.readyState==='open'&&pc.connectionState==='connected';},
  send(message:ControllerMessage){if(room.room?.match&&input?.readyState==='open')input.send(JSON.stringify(message));},
  pointer(x:number,y:number){control({type:'pointer',x,y});},
  viewport(width:number,height:number){if(!Number.isFinite(width)||!Number.isFinite(height))return;lastWidth=Math.max(160,Math.min(7680,Math.round(width)));lastHeight=Math.max(160,Math.min(7680,Math.round(height)));if(room.connected)control({type:'viewport',width:lastWidth,height:lastHeight});},
  ready(){ready=true;reportReady();},dispose
 };
}
