import type {LanRoom,RoomEvent} from './lan-room.svelte.ts';
import type {ControllerMessage} from './controller-input.ts';
import type {CanvasView} from './canvas-renderer.ts';
import type {SoundCue} from './game-sounds.ts';
import {peerConfig} from './remote-media.ts';
import {createStateEncoder,STATE_HZ,MAX_STATE_BYTES} from './state-protocol.ts';
type Signal=NonNullable<RoomEvent['signal']>;
const buttons=new Set(['up','down','left','right','a','b','c','start']);
export function createStateHost(room:LanRoom,receive:(id:number,message:ControllerMessage)=>void,command:(id:number,command:string,index?:number)=>void){
 const peers=new Map<number,{pc:RTCPeerConnection;generation:number;control:RTCDataChannel;state:RTCDataChannel;encoder:ReturnType<typeof createStateEncoder>;next:number;force:boolean;lastInput:number;sequence:number;held:Map<string,any>;dispose:()=>void;signal:(value:Signal)=>void}>();
 let disposed=false;
 function release(id:number){const peer=peers.get(id);peer?.held.clear();receive(id,{type:'releaseAll'});}
 function remove(id:number){const peer=peers.get(id);if(!peer)return;peers.delete(id);peer.dispose();room.setPeer(id,'disconnected');}
 function add(id:number,generation:number){
  remove(id);const pc=new RTCPeerConnection({...peerConfig,...room.rtcConfiguration});
  const control=pc.createDataChannel('control',{ordered:true}),state=pc.createDataChannel('state',{ordered:false,maxRetransmits:0}),input=pc.createDataChannel('input',{ordered:true});
  let closed=false,queue=Promise.resolve();const pending:RTCIceCandidateInit[]=[];
  const sendSignal=(signal:Signal)=>room.send({type:'signal',to:id,generation,signal});
  const peer={pc,generation,control,state,encoder:createStateEncoder(),next:0,force:true,lastInput:performance.now(),sequence:0,held:new Map<string,any>(),
   dispose(){if(closed)return;release(id);closed=true;pc.close();},signal(value:Signal){queue=queue.then(async()=>{if(closed)return;if(value.type==='ice'){if(value.candidate){if(pc.remoteDescription)await pc.addIceCandidate(value.candidate);else pending.push(value.candidate);}return;}if(value.type==='answer'){await pc.setRemoteDescription(value);for(const candidate of pending.splice(0))await pc.addIceCandidate(candidate);}}).catch(expire);}};
  peers.set(id,peer);room.setPeer(id,'connecting');
  function expire(){if(closed)return;remove(id);room.send({type:'drop-peer',to:id,generation});}
  pc.onicecandidate=e=>{if(!closed&&e.candidate)sendSignal({type:'ice',candidate:e.candidate.toJSON()});};
  pc.onconnectionstatechange=()=>{if(['failed','closed','disconnected'].includes(pc.connectionState))expire();};
  input.onmessage=e=>{if(closed||typeof e.data!=='string'||e.data.length>8192)return;try{
   const value=JSON.parse(e.data);if(value.type!=='input'||!Number.isSafeInteger(value.seq)||value.seq<=peer.sequence||!Array.isArray(value.held)||value.held.length>32)return;
   if(value.held.some((v:any)=>typeof v.source!=='string'||v.source.length>128||!buttons.has(v.button)))return;
   peer.sequence=value.seq;peer.lastInput=performance.now();const held=new Map<string,any>(value.held.map((v:any)=>[v.source,v]));
   if(held.size!==peer.held.size||[...held].some(([source,v])=>peer.held.get(source)?.button!==v.button))peer.next=0;
   for(const [source,v] of peer.held)if(!held.has(source)||held.get(source).button!==v.button)receive(id,{type:'release',source,button:v.button});
   for(const [source,v] of held)if(!peer.held.has(source)||peer.held.get(source).button!==v.button)receive(id,{type:'press',source,button:v.button});peer.held=held;
  }catch{/* Ignore invalid input. */}};
  control.onmessage=e=>{if(closed||typeof e.data!=='string'||e.data.length>4096)return;try{const value=JSON.parse(e.data);
   if(value.type==='ready')room.setPeer(id,'ready');
   if(value.type==='resync')peer.force=true;
   if(value.type==='releaseAll'){release(id);peer.lastInput=performance.now();}
   if(value.type==='command'&&room.room?.match&&typeof value.command==='string'){command(id,value.command,value.index);peer.next=0;}
  }catch{/* Ignore invalid controls. */}};
  control.onclose=expire;input.onclose=expire;state.onclose=expire;
  void pc.createOffer().then(offer=>pc.setLocalDescription(offer)).then(()=>{if(!closed)sendSignal({type:'offer',sdp:pc.localDescription!.sdp});}).catch(expire);
 }
 const unsubscribe=room.onEvent(event=>{
  if(disposed)return;
  if(event.type==='peer-joined'&&event.playerId!==undefined&&event.generation!==undefined)add(event.playerId,event.generation);
  if(event.type==='peer-left'&&event.playerId!==undefined)remove(event.playerId);
  if(event.type==='signal'&&event.from!==undefined&&peers.get(event.from)?.generation===event.generation&&event.signal)peers.get(event.from)?.signal(event.signal);
  if(event.type==='rtc-settings')for(const [id,peer] of peers){try{peer.pc.setConfiguration({...peerConfig,...room.rtcConfiguration});peer.pc.restartIce();void peer.pc.createOffer({iceRestart:true}).then(offer=>peer.pc.setLocalDescription(offer)).then(()=>room.send({type:'signal',to:id,generation:peer.generation,signal:{type:'offer',sdp:peer.pc.localDescription!.sdp}})).catch(()=>remove(id));}catch{remove(id);}}
  if(event.type==='closed'||event.type==='room-closed')for(const id of [...peers.keys()])remove(id);
 });
 return {
  needsView(id:number,now:number){const p=peers.get(id);return Boolean(p&&p.control.readyState==='open'&&p.state.readyState==='open'&&now>=p.next&&p.state.bufferedAmount<8192&&p.control.bufferedAmount<32768);},
  view(id:number,view:CanvasView,now:number){const p=peers.get(id);if(!p||!this.needsView(id,now))return;p.next=now+1000/STATE_HZ;const packet=p.encoder.encode(view,now,p.force),raw=JSON.stringify(packet);if(raw.length>MAX_STATE_BYTES)return;p.force=false;try{(packet.type==='baseline'?p.control:p.state).send(raw);}catch{/* Connection cleanup handles closure. */}},
  sound(id:number,cue:SoundCue){const p=peers.get(id);if(p?.control.readyState==='open'&&p.control.bufferedAmount<32768)p.control.send(JSON.stringify({type:'sound',cue}));},
  tick(now:number){for(const [id,p] of peers)if(p.held.size&&now-p.lastInput>600)release(id);},
  dispose(){disposed=true;unsubscribe();for(const id of [...peers.keys()])remove(id);}
 };
}
