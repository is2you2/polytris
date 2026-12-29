import {createSignalOutbox} from './signal-outbox.ts';
import { connectEmberModule,type ModuleEvent } from './ember-module.ts';
import { createEmberRoomEngine } from './ember-room-engine.ts';
export {polytrisDescriptor} from './polytris-descriptor.ts';
import {polytrisDescriptor} from './polytris-descriptor.ts';
import {getEmberSession} from './ember-session.ts';
/** WebSocket-shaped adapter retains the existing game/renderer event contract. */
export class EmberSocket {
 readyState=0;bufferedAmount=0;onopen:(()=>void)|null=null;onmessage:((event:{data:string})=>void)|null=null;onclose:(()=>void)|null=null;onerror:(()=>void)|null=null;
 private api:Awaited<ReturnType<typeof connectEmberModule>>|undefined;private engine:ReturnType<typeof createEmberRoomEngine>|undefined;private outbox:ReturnType<typeof createSignalOutbox>|undefined;private stopped=false;private detach:(()=>void)|undefined;
 constructor(roomId:string,mode:'versus'|'coop',count:number){
  const emit=(event:unknown)=>queueMicrotask(()=>{if(!this.stopped){if((event as any)?.type==='chat')void this.api?.chat.publish(event as any).catch(error=>console.error('[Polytris / Ember chat]',error));this.onmessage?.({data:JSON.stringify(event)});}});
  void getEmberSession().then(async api=>{
   if(this.stopped)return;this.api=api;let config:RTCConfiguration={iceServers:[]};
   let pendingConfig:RTCConfiguration|undefined;
   this.detach=api.onEvent(event=>{
    if(event.type==='chat-send'&&event.text)this.engine?.receive(undefined,{type:'chat',text:event.text});
    if(event.type==='chat-focus')emit(event);
    if(event.type==='configuration'&&event.rtcConfiguration){config=event.rtcConfiguration;if(this.engine)this.engine.updateConfiguration();else pendingConfig=config;}
    if(event.type==='rp:data')this.engine?.receive(event.from,event.data);
    if(event.type==='rp:peer-left'&&event.peerId)this.engine?.left(event.peerId);
    if(event.type==='rp:closed'){emit({type:'room-closed',reason:event.reason??'ember-disconnected'});queueMicrotask(()=>this.close());}
   });
   const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('polytrisParticipant','1');
   const opened=await api.request('open-local',{roomId,descriptor:polytrisDescriptor,url:url.href});if(this.stopped)return;
   config=pendingConfig??opened.rtcConfiguration;
   this.outbox=createSignalOutbox((peer,event)=>api.send(peer,event));
   this.engine=createEmberRoomEngine(roomId,mode,count,emit,(peer,event)=>this.outbox?.send(peer,event),()=>config,opened.joinUrls);
   this.readyState=1;this.onopen?.();
  }).catch(error=>{if(!this.stopped){console.error('[Polytris / Ember]',error);emit({type:'error',code:'EMBER_CONNECTION',message:error.message});queueMicrotask(()=>{this.onerror?.();this.close();});}});
 }
 openChat(){void this.api?.chat.open().catch(error=>console.error('[Polytris / Ember chat]',error));}
 send(data:string){if(this.readyState!==1)return;try{this.engine?.receive(undefined,JSON.parse(data));}catch{this.onerror?.();}}
 close(){if(this.stopped)return;this.stopped=true;this.readyState=3;this.outbox?.dispose();this.detach?.();void this.api?.request('close').catch(()=>{});this.onclose?.();}
}

/** A local-rendering guest borrows the same page session as its input settings. */
export class EmberGuestSocket {
 readyState=0;bufferedAmount=0;onopen:(()=>void)|null=null;onmessage:((event:{data:string})=>void)|null=null;onclose:(()=>void)|null=null;onerror:(()=>void)|null=null;
 private api:Awaited<ReturnType<typeof connectEmberModule>>|undefined;private host='';private generation=0;private detach:(()=>void)|undefined;private stopped=false;private early:unknown[]=[];
 constructor(){void this.open();}
 private emit(value:unknown){if((value as any)?.type==='joined')this.generation=(value as any).generation;queueMicrotask(()=>{if(!this.stopped)this.onmessage?.({data:JSON.stringify(value)});});}
 private async open(){try{
  const api=await getEmberSession();if(this.stopped)return;this.api=api;
  this.detach=api.onEvent(event=>{
   if(event.type==='rp:data'){if(!this.host)this.early.push(event);else if(event.from===this.host)this.emit(event.data);}
   if(event.type==='configuration')this.emit({type:'rtc-settings',rtcConfiguration:event.rtcConfiguration});
   if(event.type==='chat-focus')this.emit(event);
   if(event.type==='chat-send'&&event.text)api.send(this.host,{type:'chat',text:event.text});
   if(event.type==='rp:closed'){this.emit({type:'room-closed',reason:event.reason});queueMicrotask(()=>this.close());}
  });
  const joined=await api.request('join');if(this.stopped)return;this.host=joined.hostId;this.readyState=1;this.onopen?.();
  for(const value of this.early.splice(0) as ModuleEvent[])if(value.from===this.host)this.emit(value.data);
 }catch(error){if(!this.stopped){this.emit({type:'error',message:error instanceof Error?error.message:String(error)});queueMicrotask(()=>{this.onerror?.();this.close();});}}}
 openChat(){void this.api?.chat.open().catch(()=>{});}
 send(raw:string){if(this.readyState!==1)return;try{const value=JSON.parse(raw);if(value.type==='signal'||value.type==='remote-control')value.generation=this.generation;this.api?.send(this.host,value);}catch{this.onerror?.();}}
 publishChat(message:any){void this.api?.chat.publish(message).catch(()=>{});}
 close(){if(this.stopped)return;this.stopped=true;this.readyState=3;this.detach?.();void this.api?.request('close').catch(()=>{});this.onclose?.();}
}
