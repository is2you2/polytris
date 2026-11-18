import type { Action, GameState } from './game-rules.js';
import type { InputMessage } from './canvas-input.js';

export type ControllerButton = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'c' | 'start';
/** Device-independent values. No canvas coordinates, game state or DOM references cross this boundary. */
export type ControllerMessage =
 | { type: 'press' | 'release'; source: string; button: ControllerButton }
 | { type: 'releaseAll' };
export const keyboardButtons: Readonly<Record<string, ControllerButton>> = {
 ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right',
 KeyZ:'a', KeyX:'b', KeyC:'c', Enter:'start', Escape:'start'
};
export const padButtons: { button:number; control:ControllerButton; axis?:number; sign?:number }[] = [
 {button:12,control:'up',axis:1,sign:-1}, {button:13,control:'down',axis:1,sign:1},
 {button:14,control:'left',axis:0,sign:-1}, {button:15,control:'right',axis:0,sign:1},
 {button:0,control:'a'}, {button:1,control:'b'}, {button:2,control:'c'}, {button:9,control:'start'}
];
const actions: Record<Exclude<ControllerButton,'start'>,Action> = {
 up:'rotate', down:'rotateBack', left:'left', right:'right', a:'drop', b:'down', c:'hold'
};
/** Runs at the host; the same adapter accepts local DOM or future DataChannel values. */
export function createControllerInput(send:(message:InputMessage)=>void,status:()=>GameState['status']) {
 return (message:ControllerMessage)=>{
  if(message.type==='releaseAll'){send(message);return;}
  if(message.type==='release'){send({type:'release',source:message.source});return;}
  if(message.button==='start'){send({type:'confirm'});return;}
  if(status()!=='running'){
   if(['up','down','left','right'].includes(message.button))send({type:'navigate',direction:message.button==='up'||message.button==='left'?-1:1});
   else if(message.button==='a')send({type:'confirm'});
   else if(message.button==='b')send({type:'command',command:status()==='paused'?'resume':'exit'});
   return;
  }
  send({type:'press',source:message.source,action:actions[message.button]});
 };
}
