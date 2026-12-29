import type {LanRoom} from './lan-room.svelte.ts';
import type {ControllerMessage} from './controller-input.ts';
import type {CanvasView} from './canvas-renderer.ts';
import type {SoundCue} from './game-sounds.ts';
import {peerConfig} from './remote-media.ts';
import {createStateDecoder,MAX_STATE_BYTES} from './state-protocol.ts';
export function createStateClient(room:LanRoom,onView:(view:CanvasView)=>void,onSound:(cue:SoundCue)=>void,onState:(state:'connecting'|'connected'|'disconnected')=>void){
 const pc=new RTCPeerConnection(peerConfig),decoder=createStateDecoder(),pending:RTCIceCandidateInit[]=[];
 let control:RTCDataChannel|undefined,input:RTCDataChannel|undefined,closed=false,queue=Promise.resolve(),sequence=0,ready=false,lastResync=0;
 const held=new Map<string,{source:string;button:string}>();
 function sendControl(value:unknown){if(control?.readyState==='open'&&control.bufferedAmount<32768)control.send(JSON.stringify(value));}
 function flush(){if(input?.readyState==='open'&&input.bufferedAmount<8192)input.send(JSON.stringify({type:'input',seq:++sequence,held:[...held.values()]}));}
 function reportReady(){if(ready)sendControl({type:'ready'});}
 function disconnected(){if(closed)return;onState('disconnected');dispose();room.leave();}
 pc.onicecandidate=e=>{if(!closed&&e.candidate)room.send({type:'signal',to:0,signal:{type:'ice',candidate:e.candidate.toJSON()}});};
 pc.onconnectionstatechange=()=>{if(pc.connectionState==='connected')onState('connected');else if(['failed','disconnected','closed'].includes(pc.connectionState))disconnected();};
 pc.ondatachannel=e=>{const channel=e.channel;
  if(channel.label==='input'){input=channel;channel.onopen=flush;}
  else if(channel.label==='control'||channel.label==='state'){
   if(channel.label==='control'){control=channel;channel.onopen=()=>{reportReady();flush();};}
   channel.onmessage=event=>{if(closed||typeof event.data!=='string'||event.data.length>MAX_STATE_BYTES)return;try{const packet=JSON.parse(event.data);
    if(packet.type==='sound'){if(['move','rotate','hold','land','clear','combo','attack','pause','resume','start','win','lose','draw'].includes(packet.cue?.kind))onSound(packet.cue);return;}
    const view=decoder.accept(packet);if(view)onView(view);else if(packet.type==='state'&&performance.now()-lastResync>500){lastResync=performance.now();sendControl({type:'resync'});}
   }catch{sendControl({type:'resync'});}};
  }else channel.close();channel.onclose=disconnected;
 };
 const unsubscribe=room.onEvent(event=>{
  if(event.type==='closed'||event.type==='room-closed'){disconnected();return;}
  if(event.type==='rtc-settings'||event.type==='joined')pc.setConfiguration({...peerConfig,...room.rtcConfiguration});
  if(event.type!=='signal'||event.generation!==room.generation||!event.signal)return;
  const value=event.signal;queue=queue.then(async()=>{if(closed)return;if(value.type==='ice'){if(value.candidate){if(pc.remoteDescription)await pc.addIceCandidate(value.candidate);else pending.push(value.candidate);}return;}if(value.type==='offer'){await pc.setRemoteDescription(value);for(const candidate of pending.splice(0))await pc.addIceCandidate(candidate);await pc.setLocalDescription(await pc.createAnswer());room.send({type:'signal',to:0,signal:{type:'answer',sdp:pc.localDescription!.sdp}});}}).catch(()=>{room.fail('연결을 구성하지 못했습니다');disconnected();});
 });
 const timer=setInterval(flush,100);
 function dispose(){if(closed)return;held.clear();flush();sendControl({type:'releaseAll'});closed=true;clearInterval(timer);unsubscribe();pc.close();}
 return {
  send(message:ControllerMessage){if(message.type==='releaseAll'){held.clear();sendControl(message);}else if(message.type==='press')held.set(message.source,{source:message.source,button:message.button});else held.delete(message.source);flush();},
  command(command:string,index?:number){sendControl({type:'command',command,index});},ready(){ready=true;reportReady();},dispose
 };
}
