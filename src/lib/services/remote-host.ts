import { isLocale,type Locale } from './i18n.ts';
import { registerRemoteDiagnostics } from './remote-diagnostics.ts';
import type { LanRoom, RoomEvent } from './lan-room.svelte.ts';
import type { ControllerMessage } from './controller-input.ts';
import { peerConfig, configureRealtimeHost, limitVideoSenders } from './remote-media.ts';
type Signal=NonNullable<RoomEvent['signal']>;
const buttons=new Set(['up','down','left','right','a','b','c','start']);
function validInput(value:unknown):value is ControllerMessage{
 if(!value||typeof value!=='object')return false;const v=value as ControllerMessage;
 return v.type==='releaseAll'||(v.type==='press'||v.type==='release')&&typeof v.source==='string'&&v.source.length<=128&&buttons.has(v.button);
}
/** One host-owned media transport per remote controller. */
export function createRemoteHost(room:LanRoom,media:(player:number)=>MediaStream,receive:(player:number,message:ControllerMessage)=>void,pointer:(player:number,x:number,y:number)=>void,viewport:(player:number,width:number,height:number,pixelRatio?:number)=>void,locale:(player:number,language:Locale|null)=>void=()=>{}){
 const peers=new Map<number,{pc:RTCPeerConnection;generation:number;signal:(value:Signal)=>void;dispose:()=>void}>();let disposed=false;
 function remove(id:number){const peer=peers.get(id);if(!peer)return;peers.delete(id);locale(id,null);peer.dispose();room.setPeer(id,'disconnected');}
 function add(id:number,generation:number){
  remove(id);const pc=new RTCPeerConnection({...peerConfig,...room.rtcConfiguration}),pending:RTCIceCandidateInit[]=[];
  const stopDiagnostics=registerRemoteDiagnostics(pc,`host → P${id+1}`);
  let closed=false,queue=Promise.resolve();
  const sendSignal=(signal:Signal)=>room.send({type:'signal',to:id,generation,signal});
  const expire=()=>{receive(id,{type:'releaseAll'});room.setPeer(id,'disconnected');room.send({type:'drop-peer',to:id,generation});};
  const dispose=()=>{if(closed)return;closed=true;stopDiagnostics();receive(id,{type:'releaseAll'});pc.close();};
  peers.set(id,{pc,generation,dispose,signal(value){queue=queue.then(async()=>{
   if(closed)return;
   if(value.type==='ice'){if(value.candidate){if(pc.remoteDescription)await pc.addIceCandidate(value.candidate);else pending.push(value.candidate);}return;}
   if(value.type!=='answer')return;await pc.setRemoteDescription(value);await limitVideoSenders(pc);for(const candidate of pending.splice(0))await pc.addIceCandidate(candidate);
  }).catch(()=>{if(!closed)expire();});}});room.setPeer(id,'connecting');
  pc.onicecandidate=event=>{if(!closed&&event.candidate)sendSignal({type:'ice',candidate:event.candidate.toJSON()});};
  pc.onconnectionstatechange=()=>{if(closed)return;if(['disconnected','failed','closed'].includes(pc.connectionState)){dispose();expire();}};
  // Deliver controller events immediately without ordered retransmission.
  const input=configureRealtimeHost(pc,media(id));
  input.onmessage=event=>{if(typeof event.data!=='string'||event.data.length>2048||!room.room?.match)return;try{const value=JSON.parse(event.data);if(validInput(value))receive(id,value);}catch{/* Ignore malformed input. */}};
  input.onclose=()=>{if(!closed){dispose();expire();}};
  void pc.createOffer().then(offer=>pc.setLocalDescription(offer)).then(()=>{if(!closed)sendSignal({type:'offer',sdp:pc.localDescription!.sdp});}).catch(()=>{if(!closed)expire();});
 }
 const unsubscribe=room.onEvent(event=>{
  if(disposed)return;
  if(event.type==='rtc-settings')for(const [id,peer] of peers){
   try{peer.pc.setConfiguration({...peerConfig,...room.rtcConfiguration});peer.pc.restartIce();
    void peer.pc.createOffer({iceRestart:true}).then(offer=>peer.pc.setLocalDescription(offer)).then(()=>room.send({type:'signal',to:id,generation:peer.generation,signal:{type:'offer',sdp:peer.pc.localDescription!.sdp}})).catch(()=>room.fail('영상 연결을 구성하지 못했습니다'));
   }catch{room.fail('영상 연결을 구성하지 못했습니다');}
  }
  if(event.type==='peer-joined'&&event.playerId!==undefined&&event.generation!==undefined){if(event.viewport)viewport(event.playerId,event.viewport.width,event.viewport.height,event.viewport.pixelRatio);add(event.playerId,event.generation);}
  if(event.type==='peer-left'&&event.playerId!==undefined)remove(event.playerId);
  if(event.type==='signal'&&event.from!==undefined&&event.signal&&peers.get(event.from)?.generation===event.generation)peers.get(event.from)?.signal(event.signal);
  if(event.type==='remote-control'&&event.from!==undefined&&peers.get(event.from)?.generation===event.generation){
   const value=event.control;if(value?.type==='viewer-ready')room.setPeer(event.from,'ready');
   if(value?.type==='language'&&isLocale(value.language))locale(event.from,value.language);
   if(value?.type==='viewport')viewport(event.from,value.width,value.height,value.pixelRatio);
   if(value?.type==='pointer'&&room.room?.match)pointer(event.from,value.x,value.y);
  }
  if(event.type==='closed'||event.type==='room-closed')for(const id of [...peers.keys()])remove(id);
 });
 return {dispose(){disposed=true;unsubscribe();for(const id of [...peers.keys()])remove(id);}};
}
