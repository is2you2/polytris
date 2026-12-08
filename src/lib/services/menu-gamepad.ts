import {activePadControls,padTokens,type PadBindings} from './control-bindings.ts';
export type PadMenuAction='up'|'down'|'left'|'right'|'confirm'|'back';
/** Neutral arming prevents a held gameplay/confirm button from activating a new menu. */
export function createMenuGamepad(config:()=>{gamepad:number|null;bindings:PadBindings},send:(action:PadMenuAction)=>void){
 let context='',armed=false,previous=new Set<string>(),repeatAt=0;
 return {poll(pads:readonly (Gamepad|null)[],now:number,enabled:boolean,key:string){
  if(!enabled){armed=false;previous.clear();context=key;return;}
  if(context!==key){context=key;armed=false;previous.clear();}
  const settings=config(),pressed=new Set<string>();
  for(const pad of pads)if(pad?.connected&&(settings.gamepad===null||settings.gamepad===-1||pad.index===settings.gamepad))for(const control of activePadControls(settings.bindings,padTokens(pad)))pressed.add(control);
  if(!armed){if(!pressed.size)armed=true;previous=pressed;return;}
  const fresh=(id:string)=>pressed.has(id)&&!previous.has(id);
  if(fresh('b'))send('back');else if(fresh('a')||fresh('start'))send('confirm');
  else {const direction=(['up','down','left','right'] as const).find(id=>pressed.has(id));if(direction&&(fresh(direction)||now>=repeatAt)){send(direction);repeatAt=now+(fresh(direction)?300:100);}}
  previous=pressed;
 }};
}
