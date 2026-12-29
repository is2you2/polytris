import { defaultKeyboard, defaultPad, validPad, type KeyboardBindings, type PadBindings } from './control-bindings.ts';
export const MAX_LOCAL_PLAYERS=4;
export type LocalPlayerControls={keyboard:0|1|null;gamepad:number|null;bindings:PadBindings};
export const secondKeyboard:KeyboardBindings={left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',a:'KeyF',b:'KeyG',c:'KeyH',start:'Space'};
export const defaultKeyboards=()=>[{...defaultKeyboard},{...secondKeyboard}];
export const defaultPlayers=():LocalPlayerControls[]=>Array.from({length:MAX_LOCAL_PLAYERS},(_,i)=>({keyboard:i<2?i as 0|1:null,gamepad:i===0?0:null,bindings:structuredClone(defaultPad)}));
export function validPlayers(value:unknown):value is LocalPlayerControls[]{
 if(!Array.isArray(value)||value.length!==MAX_LOCAL_PLAYERS)return false;
 const keys=new Set<number>(),pads=new Set<number>();
 return value.every(p=>{
  if(!p||!validPad(p.bindings)||![null,0,1].includes(p.keyboard))return false;
  if(p.keyboard!==null){if(keys.has(p.keyboard))return false;keys.add(p.keyboard);}
  if(p.gamepad!==null){if(!Number.isInteger(p.gamepad)||p.gamepad<0||p.gamepad>31||pads.has(p.gamepad))return false;pads.add(p.gamepad);}
  return true;
 });
}
/** Selecting an occupied device swaps assignments instead of controlling two players. */
export function assignDevice(players:LocalPlayerControls[],player:number,device:'keyboard'|'gamepad',value:number|null){
 if(!Number.isInteger(player)||player<0||player>=MAX_LOCAL_PLAYERS||!players[player]||value!==null&&(!Number.isInteger(value)||value<0||value>(device==='keyboard'?1:31)))return players;
 const previous=players[player][device],other=value===null?-1:players.findIndex((p,i)=>i!==player&&p[device]===value);
 return players.map((p,i)=>({...p,[device]:i===player?value:i===other?previous:p[device]})) as LocalPlayerControls[];
}
