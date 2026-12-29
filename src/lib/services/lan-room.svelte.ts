import { EmberSocket,EmberGuestSocket } from './ember-socket.ts';
export type RoomMatch={id:string;seed:number;sequenceVersion:number;startedAt:string;playerIds:number[];teams?:Record<number,import('./multiplayer-limits.ts').Team>};
export type Room={roomId:string;mode:'versus'|'coop';playerCount:number;teamMode?:boolean;hostConnected:boolean;match:RoomMatch|null;slots:{playerId:number;connected:boolean;generation:number;owner:'local'|'remote'|'computer'|null;team?:import('./multiplayer-limits.ts').Team;botLevel?:import('./bot-planner.ts').BotLevel}[];joinUrls:string[]};
export type Network={port:number;clientPort:number;addresses:{interface:string;address:string;family:string;origin:string;clientOrigin:string;wsUrl:string}[];local:{origin:string;clientOrigin:string;wsUrl:string}};
export type RemoteControl={type:'language';language:import('./i18n.ts').Locale}|{type:'viewer-ready'}|{type:'viewport';width:number;height:number;pixelRatio?:number}|{type:'pointer';x:number;y:number};
export type RoomEvent={type:string;open?:boolean;rtcConfiguration?:RTCConfiguration;room?:Room;playerId?:number;generation?:number;from?:number;signal?:RTCSessionDescriptionInit|{type:'ice';candidate:RTCIceCandidateInit|null};match?:RoomMatch;reason?:string;control?:RemoteControl;viewport?:{width:number;height:number;pixelRatio?:number}};
export type LanRoom=ReturnType<typeof createLanRoom>;
const messages:Record<string,string>={ROOM_NOT_FOUND:'방을 찾을 수 없습니다',HOST_NOT_READY:'호스트 연결을 기다려주세요',ROOM_FULL:'빈 컨트롤러가 없습니다',MATCH_NOT_READY:'모든 참여자의 연결을 기다려주세요',HOST_CONNECTED:'이미 연결된 호스트입니다',ROOM_LIMIT:'방을 더 만들 수 없습니다'};
export function roomFromUrl(url:string){const value=new URL(url).searchParams.get('room');return value&&/^[a-f0-9]{12}$/.test(value)?value:null;}
export function createLanRoom(){
 let room=$state<Room|null>(null),network=$state<Network|null>(null),connected=$state(false),error=$state(''),playerId=$state(0),generation=$state(0);
 let chat=$state<{from:number;text:string;timestamp:string}[]>([]),peers=$state<Record<number,string>>({});
 let rtcConfiguration:RTCConfiguration={iceServers:[]};
 let socket:WebSocket|EmberSocket|EmberGuestSocket|undefined,epoch=0,serial=0;
 const requests=new Map<string,{resolve:(value:{playerId:number;generation:number})=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
 function cancelRequests(){for(const request of requests.values()){clearTimeout(request.timer);request.reject(new Error('서버 연결이 종료되었습니다'));}requests.clear();}
 function request(type:string,values:Record<string,unknown>={}){return new Promise<{playerId:number;generation:number}>((resolve,reject)=>{
  const requestId=String(++serial),timer=setTimeout(()=>{requests.delete(requestId);reject(new Error('입력기 연결 시간이 초과되었습니다'));},5000);
  requests.set(requestId,{resolve,reject,timer});if(!send({type,requestId,...values})){clearTimeout(timer);requests.delete(requestId);reject(new Error('서버에 연결되지 않았습니다'));}
 });}
 const listeners=new Set<(event:RoomEvent)=>void>();
 const emit=(event:RoomEvent)=>listeners.forEach(fn=>fn(event));
 function send(value:unknown){if(socket?.readyState!==WebSocket.OPEN||socket.bufferedAmount>65536)return false;socket.send(JSON.stringify(value));return true;}
 function leave(){cancelRequests();epoch++;const previous=socket;socket=undefined;connected=false;room=null;peers={};chat=[];if(previous){if(previous.readyState===WebSocket.OPEN)previous.send(JSON.stringify({type:'leave'}));previous.close();}emit({type:'closed'});}
 async function connect(id:string,role:'host'|'participant',hostToken?:string,viewport?:{width:number;height:number;pixelRatio?:number},embedded?:{mode:'versus'|'coop';count:number}){
  const version=epoch,url=new URL('/ws',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
  const ws=embedded?new EmberSocket(id,embedded.mode,embedded.count):role==='participant'&&window.parent!==window&&new URL(location.href).searchParams.has('polytrisParticipant')?new EmberGuestSocket():new WebSocket(url);socket=ws;
  await new Promise<void>((resolve,reject)=>{
   let joined=false;const timeout=setTimeout(()=>{ws.close();reject(new Error('서버 연결 시간이 초과되었습니다'));},ws instanceof EmberSocket||ws instanceof EmberGuestSocket?30000:8000);
   ws.onopen=()=>{if(version!==epoch){ws.close();return;}send({type:'join',roomId:id,role,hostToken,viewport});};
   ws.onmessage=(event:{data:string})=>{
    if(version!==epoch)return;
    let value;try{value=JSON.parse(event.data);}catch{return;}
    if(value.requestId&&requests.has(value.requestId)){const pending=requests.get(value.requestId)!;clearTimeout(pending.timer);requests.delete(value.requestId);if(value.type==='error')pending.reject(new Error(messages[value.code]??'입력기를 연결하지 못했습니다'));else pending.resolve(value);return;}
    if(value.type==='error'){if(joined&&['STALE_GENERATION','PEER_NOT_CONNECTED'].includes(value.code))return;error=messages[value.code]??value.message??'서버 요청을 처리하지 못했습니다';if(!joined){clearTimeout(timeout);reject(new Error(error));ws.close();}return;}
    if(value.rtcConfiguration)rtcConfiguration=value.rtcConfiguration;
    if(value.type==='joined'){joined=true;clearTimeout(timeout);connected=true;room=value.room;playerId=value.playerId;generation=value.generation;resolve();}
    if(value.type==='room-state')room=value.room;
    if(value.type==='match-start'&&room)room={...room,match:value.match};
    if(value.type==='chat'&&ws instanceof EmberGuestSocket)ws.publishChat(value);
    if(value.type==='chat')chat=[...chat.slice(-49),{from:value.from,text:value.text,timestamp:value.timestamp}];
    if(value.type==='room-closed')error='호스트가 방을 닫았습니다';
    emit(value);
   };
   ws.onerror=()=>{if(version===epoch&&!error)error=embedded?'Ember 모듈 연결에 실패했습니다':'Node 서버에 연결할 수 없습니다';};
   ws.onclose=()=>{clearTimeout(timeout);if(!joined)reject(new Error(error||'서버 연결이 종료되었습니다'));if(version===epoch){cancelRequests();connected=false;peers={};if(joined&&!error)error='서버 연결이 종료되었습니다';emit({type:'closed'});}};
  });
 }
 return {get managedChat(){return connected&&(socket instanceof EmberSocket||socket instanceof EmberGuestSocket);},openChat(){if(socket instanceof EmberSocket||socket instanceof EmberGuestSocket){socket.openChat();return true;}return false;},get rtcConfiguration(){return rtcConfiguration;},
  get room(){return room;},get network(){return network;},get connected(){return connected;},get error(){return error;},get playerId(){return playerId;},get generation(){return generation;},get chats(){return chat;},get peers(){return peers;},
  setPeer(id:number,state:string){peers={...peers,[id]:state};},
  onEvent(listener:(event:RoomEvent)=>void){listeners.add(listener);return ()=>listeners.delete(listener);},
  send,leave,
  async host(mode:'versus'|'coop',playerCount:number){
   leave();error='';const version=epoch;
   if(window.parent!==window){const id=Array.from(crypto.getRandomValues(new Uint8Array(6)),v=>v.toString(16).padStart(2,'0')).join('');await connect(id,'host',undefined,undefined,{mode,count:playerCount});return;}
   const results=await Promise.all([fetch('/api/network'),fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode,playerCount})})]);
   if(results.some(r=>!r.ok))throw new Error('Node 서버에 연결할 수 없습니다');
   const [info,created]=await Promise.all(results.map(r=>r.json()));if(version!==epoch)return;
   network=info;room=created;await connect(created.roomId,'host',created.hostToken);
  },
  async join(id:string,viewport?:{width:number;height:number;pixelRatio?:number}){if(socket||room)leave();error='';await connect(id,'participant',undefined,viewport);},
  configureRoom(playerCount:number,teamMode:boolean){return request('configure-room',{playerCount,teamMode});},
  setTeam(playerId:number,team:import('./multiplayer-limits.ts').Team){return request('set-team',{playerId,team});},
  claimLocal(playerId?:number){return request('claim-local',playerId===undefined?{}:{playerId});},
  releaseLocal(playerId:number,generation:number){return request('release-local',{playerId,generation});},
  configureComputer(playerId:number,level:import('./bot-planner.ts').BotLevel|null,generation?:number){return request('configure-computer',{playerId,level,generation});},
  start(){send({type:'start'});},
  sendChat(text:string){if(text.trim()){if(connected)send({type:'chat',text:text.trim()});else chat=[...chat.slice(-49),{from:0,text:text.trim(),timestamp:new Date().toISOString()}];}},
  fail(message:string){error=message;}
 };
}
