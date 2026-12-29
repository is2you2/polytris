import {MAX_ROOM_PLAYERS} from './multiplayer-limits.ts';
import type {CanvasView} from './canvas-renderer.ts';
import type {GameState} from './game-rules.ts';
export const STATE_PROTOCOL=1;
export const STATE_HZ=20;
export const MAX_STATE_BYTES=262144;
type JSONValue=null|boolean|number|string|JSONValue[]|{[key:string]:JSONValue};
type Patch=[string[],JSONValue,boolean?][];
export type StatePacket={type:'baseline';version:1;id:number;view:JSONValue}|{type:'state';version:1;id:number;base:number;patch:Patch};
const colors=['','mint','purple','orange','blue','pink','yellow','cyan','garbage'];
function boardRow(row:string[]){const raw=row.map(color=>String(colors.indexOf(color))).join(''),runs='~'+(raw.match(/(.)\1*/g)??[]).map(run=>`${run.length}:${run[0]}`).join(',');return runs.length<raw.length?runs:raw;}
function readRow(row:string){
 if(typeof row!=='string')throw Error('Invalid board');
 let raw=row;if(row.startsWith('~')){const runs=row.slice(1).split(',');let total=0;raw=runs.map(run=>{if(!/^\d+:[0-8]$/.test(run))throw Error('Invalid row');const [n,color]=run.split(':'),count=Number(n);total+=count;if(count<1||total>MAX_ROOM_PLAYERS*6)throw Error('Invalid row');return color.repeat(count);}).join('');}
 if(raw.length<1||raw.length>MAX_ROOM_PLAYERS*6||!/^[0-8]+$/.test(raw))throw Error('Invalid board');return [...raw].map(c=>colors[Number(c)]);
}
function renderPiece<T extends {spawnCells?:unknown}>(piece:T){const {spawnCells,...rest}=piece;return rest;}

function packState(state:GameState,collection:boolean){
 const {bag,fallMs,lockMs,lockResets,lastEvent,attackEvent,...rest}=state;
 return {...rest,active:renderPiece(state.active),next:state.next.slice(0,3),collection:collection?state.collection:{...state.collection,shapes:[]},board:state.board.map(boardRow)};
}
/** Replicate render data only: no RNG bag, timers, DOM, media or executable payloads. */
export function packView(view:CanvasView):JSONValue{
 const {state,coopPlayers,opponents,...rest}=view;
 return JSON.parse(JSON.stringify({...rest,state:packState(state,Boolean(view.selectionPending)),
  ...(coopPlayers?{coopPlayers:coopPlayers.map(player=>({...player,state:{active:renderPiece(player.state.active),pieces:player.state.pieces,...(view.localCoopPlayers?.includes(player.playerId)?{next:player.state.next,held:player.state.held,holdUsed:player.state.holdUsed}:{})}}))}:{}),
  ...(opponents?{opponents:opponents.map(player=>({...player,state:packState(player.state,false)}))}:{})}));
}
function unpackState(value:any,board?:string[][]):GameState{
 if(!value||!value.active||!Array.isArray(value.active.cells)||value.active.cells.length>100)throw Error('Invalid state');
 const decoded=board??value.board?.map(readRow);
 if(!Array.isArray(decoded)||decoded.length<1||decoded.length>80||decoded.some(row=>row.length!==decoded[0].length))throw Error('Invalid board');
 return {...value,board:decoded,bag:[],fallMs:0,lockMs:0,lockResets:0,lastEvent:null};
}
export function unpackView(value:JSONValue):CanvasView{
 const v=value as any;if(!v||!['coop','versus'].includes(v.mode)||!Number.isInteger(v.playerId)||v.playerId<0||v.playerId>=MAX_ROOM_PLAYERS)throw Error('Invalid view');
 const state=unpackState(v.state);
 if(v.coopPlayers?.length>MAX_ROOM_PLAYERS||v.opponents?.length>3)throw Error('Invalid roster');
 return {...v,state,coopPlayers:v.coopPlayers?.map((p:any)=>({...p,state:unpackState({...state,...p.state},state.board)})),opponents:v.opponents?.map((p:any)=>({...p,state:unpackState(p.state)}))};
}
function object(v:JSONValue):v is {[key:string]:JSONValue}{return v!==null&&typeof v==='object'&&!Array.isArray(v);}
function diff(a:JSONValue,b:JSONValue,path:string[]=[],out:Patch=[]):Patch{
 if(JSON.stringify(a)===JSON.stringify(b))return out;
 if(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length){for(let i=0;i<b.length;i++)diff(a[i],b[i],[...path,String(i)],out);}
 else if(object(a)&&object(b)){for(const key of Object.keys(a))if(!(key in b))out.push([[...path,key],null,true]);for(const key of Object.keys(b)){if(key in a)diff(a[key],b[key],[...path,key],out);else out.push([[...path,key],b[key]]);}}
 else out.push([path,b]);return out;
}
/** Deltas are independently based on a reliable baseline, never the previous lossy frame. */
export function createStateEncoder(){let base:JSONValue|null=null,baseId=0,sequence=0,at=-Infinity,signature='';
 return {encode(view:CanvasView,now:number,force=false):StatePacket{const value=packView(view),id=++sequence,nextSignature=[view.mode,view.state.seed,view.state.board.length,view.state.board[0].length,Boolean(view.lobby),Boolean(view.selectionPending)].join(':');if(base===null||force||nextSignature!==signature||now-at>=2000){signature=nextSignature;base=value;baseId=id;at=now;return {type:'baseline',version:1,id,view:value};}return {type:'state',version:1,id,base:baseId,patch:diff(base,value)};}};
}
export function createStateDecoder(){let base:JSONValue|null=null,baseId=0,latest=0;
 return {accept(packet:StatePacket):CanvasView|null{
  if(!packet||packet.version!==STATE_PROTOCOL||!Number.isSafeInteger(packet.id)||packet.id<=latest)return null;
  let value:JSONValue;
  if(packet.type==='baseline'){value=packet.view;}
  else if(packet.type==='state'){
   if(base===null||packet.base!==baseId)return null;if(!Array.isArray(packet.patch)||packet.patch.length>2048)throw Error('Invalid patch');value=structuredClone(base);
   for(const [path,replacement,remove] of packet.patch){if(!Array.isArray(path)||path.length>12||path.some(k=>typeof k!=='string'||['__proto__','constructor','prototype'].includes(k)))throw Error('Invalid path');if(!path.length){value=replacement;continue;}let target:any=value;for(const key of path.slice(0,-1)){if(!target||typeof target!=='object'||!Object.hasOwn(target,key))throw Error('Invalid path');target=target[key];}if(!target||typeof target!=='object')throw Error('Invalid target');if(remove)delete target[path.at(-1)!];else target[path.at(-1)!]=replacement;}
  }else return null;
  const view=unpackView(value);latest=packet.id;if(packet.type==='baseline'){base=value;baseId=packet.id;}return view;
 },reset(){base=null;baseId=latest=0;}};
}
