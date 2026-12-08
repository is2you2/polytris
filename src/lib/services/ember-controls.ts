import {defaultKeyboard,defaultPad,type KeyboardBindings,type PadBindings} from './control-bindings.ts';
export type EmberInputConfig={keys:Record<string,string>;pads:Record<string,number>;axes:Record<string,number>;padIndex:number};
const ids={up:'up',down:'down',left:'left',right:'right',a:'a',b:'b',x:'c',start:'start'} as const;
export function emberBindings(value:unknown){
 const config=value as EmberInputConfig;if(!config||!config.keys||!config.pads||!Number.isInteger(config.padIndex)||config.padIndex< -1||config.padIndex>31)return null;
 const keyboard:KeyboardBindings={...defaultKeyboard},bindings:PadBindings=structuredClone(defaultPad);
 for(const [id,control] of Object.entries(ids)){
  const key=config.keys[id],button=config.pads[id];
  if(typeof key==='string'&&/^[A-Za-z][A-Za-z0-9]*$/.test(key))keyboard[control]=key;
  if(Number.isInteger(button)&&button>=0&&button<32)bindings[control]=[[`button:${button}`]];
 }
 // Standard stick navigation remains available alongside the configured D-pad buttons.
 for(const direction of ['left','right','up','down'] as const)bindings[direction].push(...defaultPad[direction].filter(chord=>chord[0].startsWith('axis:')));
 return {keyboard,bindings,gamepad:config.padIndex};
}
