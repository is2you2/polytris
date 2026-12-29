import {MAX_LOCAL_PLAYERS} from './local-controls.ts';
import {MAX_ROOM_PLAYERS,defaultTeam} from './multiplayer-limits.ts';
import type { Room } from './lan-room.svelte.ts';
/** Authoritative controller roster lives in the game host, never in Ember. */
export function createEmberRoomEngine(roomId:string,mode:'versus'|'coop',count:number,emit:(event:any)=>void,deliver:(peer:string,event:any)=>void,configuration:()=>RTCConfiguration,joinUrls:string[]){
 const room:Room={roomId,mode,playerCount:count,hostConnected:true,match:null,joinUrls,slots:Array.from({length:count},(_,i)=>({playerId:i,connected:i===0,generation:0,owner:i===0?'local':null}))};
 const remotes=new Map<string,number>(),chatTimes=new Map<string,number[]>();
 const publish=(m:any)=>{emit(structuredClone(m));if(remotes.size)deliver('*',m);};
 const state=()=>{const event={type:'room-state',room};emit(structuredClone(event));if(room.match&&remotes.size)deliver('*',event);};
 function left(peer:string){const id=remotes.get(peer);if(id===undefined)return;remotes.delete(peer);chatTimes.delete(peer);const slot=room.slots[id];slot.connected=false;slot.owner=null;publish({type:'peer-left',playerId:id,generation:slot.generation});state();}
 function error(peer:string|undefined,m:any,code:string){const event={type:'error',code,requestId:m.requestId};if(peer)deliver(peer,event);else emit(event);}
 function receive(peer:string|undefined,m:any){
  if(!m||typeof m.type!=='string')return;
  if(m.type==='join'){
   if(!peer){emit({type:'joined',playerId:0,generation:0,room,rtcConfiguration:configuration()});return;}
   let id=remotes.get(peer);
   if(id===undefined){id=room.slots.find(s=>s.playerId>0&&!s.connected&&(!room.match||room.match.playerIds.includes(s.playerId)))?.playerId;if(id===undefined){error(peer,m,'ROOM_FULL');return;}remotes.set(peer,id);const slot=room.slots[id];slot.connected=true;slot.owner='remote';slot.generation++;}
   const slot=room.slots[id];deliver(peer,{type:'joined',playerId:id,generation:slot.generation,room,rtcConfiguration:configuration()});
   const v=m.viewport;emit({type:'peer-joined',playerId:id,generation:slot.generation,rtcConfiguration:configuration(),...(validViewport(v)?{viewport:v}:{})});state();return;
  }
  if(peer&&!remotes.has(peer))return;
  const from=peer?remotes.get(peer)!:0,slot=room.slots[from];
  if(m.type==='leave'){if(peer)left(peer);return;}
  if(m.type==='signal'){
   const s=m.signal;if(!s||s.type!=='ice'&&s.type!==(peer?'answer':'offer'))return;
   if(s.type!=='ice'&&(typeof s.sdp!=='string'||s.sdp.length>32768))return;
   if(s.type==='ice'&&s.candidate!==null&&(typeof s.candidate?.candidate!=='string'||s.candidate.candidate.length>4096))return;
   if(peer){if(m.generation!==slot.generation)return;emit({type:'signal',from,generation:slot.generation,signal:s});}
   else{const destination=[...remotes].find(([,id])=>id===m.to);if(destination&&room.slots[m.to].generation===m.generation)deliver(destination[0],{type:'signal',from:0,generation:m.generation,signal:s});}return;
  }
  if(m.type==='remote-control'&&peer){const c=m.control;if(c?.type==='viewport'&&!validViewport(c)||c?.type==='pointer'&&(!Number.isFinite(c.x)||!Number.isFinite(c.y)||c.x<0||c.x>1||c.y<0||c.y>1))return;if(['viewer-ready','viewport','pointer','language'].includes(c?.type))emit({type:'remote-control',from,generation:slot.generation,control:c});return;}
  if(m.type==='chat'){
   if(typeof m.text!=='string'||!m.text.trim()||m.text.length>1000)return;const now=Date.now(),key=peer??'host',times=(chatTimes.get(key)??[]).filter(t=>now-t<10000);if(times.length>=5)return;times.push(now);chatTimes.set(key,times);publish({type:'chat',from,text:m.text.trim(),timestamp:new Date(now).toISOString()});return;
  }
  if(peer)return;
  if(m.type==='configure-room'){
   if(room.match||!Number.isInteger(m.playerCount)||m.playerCount<2||m.playerCount>MAX_ROOM_PLAYERS||room.slots.some(s=>s.connected&&s.playerId>=m.playerCount)){error(undefined,m,'ROOM_FULL');return;}
   room.slots=Array.from({length:m.playerCount},(_,id)=>room.slots[id]??{playerId:id,connected:false,generation:0,owner:null});room.playerCount=m.playerCount;room.teamMode=room.mode==='versus'&&m.teamMode===true;
   for(const s of room.slots)s.team??=defaultTeam(s.playerId);emit({type:'controller-configured',requestId:m.requestId,playerId:0,generation:0});state();return;
  }
  if(m.type==='set-team'){
   const s=room.slots[m.playerId];if(room.match||!room.teamMode||!s||!['A','B','C','D'].includes(m.team)){error(undefined,m,'ROOM_FULL');return;}s.team=m.team;emit({type:'controller-configured',requestId:m.requestId,playerId:s.playerId,generation:s.generation});state();return;
  }
  if(m.type==='start'){if(room.match||room.slots.filter(s=>s.connected).length<2)return;if(room.teamMode&&new Set(room.slots.filter(s=>s.connected).map(s=>s.team??defaultTeam(s.playerId))).size<2)return;const data=crypto.getRandomValues(new Uint32Array(2));room.match={id:data[0].toString(16),seed:data[1],sequenceVersion:1,startedAt:new Date().toISOString(),playerIds:room.slots.filter(s=>s.connected).map(s=>s.playerId),...(room.teamMode?{teams:Object.fromEntries(room.slots.filter(s=>s.connected).map(s=>[s.playerId,s.team??defaultTeam(s.playerId)]))}:{})};publish({type:'match-start',match:room.match});state();return;}
  if(m.type==='drop-peer'){const target=[...remotes].find(([,id])=>id===m.to&&room.slots[id].generation===m.generation);if(target){deliver(target[0],{type:'room-closed',reason:'controller-disconnected'});left(target[0]);}return;}
  if(m.type==='claim-local'&&room.slots.filter(s=>s.owner==='local').length>=MAX_LOCAL_PLAYERS){error(undefined,m,'ROOM_FULL');return;}
  if(m.type==='claim-local'||m.type==='release-local'||m.type==='configure-computer'){
   const s=m.type==='claim-local'?room.slots.find(s=>s.playerId>0&&!s.connected&&(m.playerId===undefined||m.playerId===s.playerId)&&(!room.match||room.match.playerIds.includes(s.playerId))):room.slots.find(s=>s.playerId===m.playerId&&s.playerId>0&&s.owner!=='remote');
   if(!s){error(undefined,m,'ROOM_FULL');return;}
   if(m.type==='configure-computer'){
    if(room.mode!=='versus'||room.match||m.level!==null&&!['easy','normal','hard'].includes(m.level)||s.connected&&s.owner!=='computer'){error(undefined,m,'ROOM_FULL');return;}
    if(s.owner==='computer'&&s.generation!==m.generation){error(undefined,m,'STALE_GENERATION');return;}
    if(m.level!==null){if(!s.connected)s.generation++;s.connected=true;s.owner='computer';s.botLevel=m.level;}else{s.connected=false;s.owner=null;delete s.botLevel;}
   }else if(m.type==='claim-local'){s.connected=true;s.owner='local';s.generation++;}
   else{if(s.owner!=='local'||s.generation!==m.generation){error(undefined,m,'STALE_GENERATION');return;}s.connected=false;s.owner=null;}
   emit({type:'controller-configured',requestId:m.requestId,playerId:s.playerId,generation:s.generation});state();
  }
 }
 function validViewport(v:any){return v&&Number.isFinite(v.width)&&Number.isFinite(v.height)&&v.width>=1&&v.height>=1&&v.width<=7680&&v.height<=7680&&(v.pixelRatio===undefined||Number.isFinite(v.pixelRatio)&&v.pixelRatio>=.25&&v.pixelRatio<=8);}
 return {receive,left,state,updateConfiguration(){publish({type:'rtc-settings',rtcConfiguration:configuration()});},get room(){return room;}};
}
