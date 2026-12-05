import { connectEmberModule,type RemoteDescriptor } from './ember-module.ts';
import { createEmberRoomEngine } from './ember-room-engine.ts';
export const polytrisDescriptor:RemoteDescriptor={version:1,id:'polytris',title:'POLYTRIS',chat:true,layout:'buttons',controls:[{id:'up',label:'↑'},{id:'down',label:'↓'},{id:'left',label:'←'},{id:'right',label:'→'},{id:'a',label:'A'},{id:'b',label:'B'},{id:'x',label:'C',binding:'c'},{id:'start',label:'START'}]};
/** WebSocket-shaped adapter retains the existing game/renderer event contract. */
export class EmberSocket {
 readyState=0;bufferedAmount=0;onopen:(()=>void)|null=null;onmessage:((event:{data:string})=>void)|null=null;onclose:(()=>void)|null=null;onerror:(()=>void)|null=null;
 private api:Awaited<ReturnType<typeof connectEmberModule>>|undefined;private engine:ReturnType<typeof createEmberRoomEngine>|undefined;private stopped=false;
 constructor(roomId:string,mode:'versus'|'coop',count:number){
  const emit=(event:unknown)=>queueMicrotask(()=>{if(!this.stopped){if((event as any)?.type==='chat')void this.api?.chat.publish(event as any).catch(error=>console.error('[Polytris / Ember chat]',error));this.onmessage?.({data:JSON.stringify(event)});}});
  void connectEmberModule().then(async api=>{
   if(this.stopped){api.dispose();return;}this.api=api;let config:RTCConfiguration={iceServers:[]};
   let pendingConfig:RTCConfiguration|undefined;
   api.onEvent(event=>{
    if(event.type==='chat-send'&&event.text)this.engine?.receive(undefined,{type:'chat',text:event.text});
    if(event.type==='chat-focus')emit(event);
    if(event.type==='configuration'&&event.rtcConfiguration){config=event.rtcConfiguration;if(this.engine)this.engine.updateConfiguration();else pendingConfig=config;}
    if(event.type==='rp:data')this.engine?.receive(event.from,event.data);
    if(event.type==='rp:peer-left'&&event.peerId)this.engine?.left(event.peerId);
    if(event.type==='rp:closed'){emit({type:'room-closed',reason:event.reason??'ember-disconnected'});queueMicrotask(()=>this.close());}
   });
   const opened=await api.request('open',{roomId,descriptor:polytrisDescriptor});if(this.stopped){api.dispose();return;}
   config=pendingConfig??opened.rtcConfiguration;
   this.engine=createEmberRoomEngine(roomId,mode,count,emit,(peer,event)=>api.send(peer,event),()=>config,opened.joinUrls);
   this.readyState=1;this.onopen?.();
  }).catch(error=>{if(!this.stopped){console.error('[Polytris / Ember]',error);emit({type:'error',code:'EMBER_CONNECTION',message:error.message});queueMicrotask(()=>{this.onerror?.();this.close();});}});
 }
 openChat(){void this.api?.chat.open().catch(error=>console.error('[Polytris / Ember chat]',error));}
 send(data:string){if(this.readyState!==1)return;try{this.engine?.receive(undefined,JSON.parse(data));}catch{this.onerror?.();}}
 close(){if(this.stopped)return;this.stopped=true;this.readyState=3;this.api?.dispose();this.onclose?.();}
}
