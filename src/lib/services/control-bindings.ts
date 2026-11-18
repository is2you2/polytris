import { tr } from './i18n.ts';
import type { ControllerButton } from './controller-input.ts';
export const controls:{id:ControllerButton;label:string}[]=[{id:'left',label:'왼쪽'},{id:'right',label:'오른쪽'},{id:'up',label:'시계 회전'},{id:'down',label:'반시계 회전'},{id:'a',label:'빠른 착지'},{id:'b',label:'한 칸 내리기'},{id:'c',label:'보관'},{id:'start',label:'일시정지 / 확인'}];
export type KeyboardBindings=Record<ControllerButton,string>;
export type PadBindings=Record<ControllerButton,string[][]>;
export const defaultKeyboard:KeyboardBindings={left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown',a:'KeyZ',b:'KeyX',c:'KeyC',start:'Enter'};
export const defaultPad:PadBindings={left:[['button:14'],['axis:0:-1']],right:[['button:15'],['axis:0:1']],up:[['button:12'],['axis:1:-1']],down:[['button:13'],['axis:1:1']],a:[['button:0']],b:[['button:1']],c:[['button:2']],start:[['button:9']]};
export function keyboardChord(event:Pick<KeyboardEvent,'code'|'ctrlKey'|'altKey'|'shiftKey'|'metaKey'>){
 if(/^(Control|Alt|Shift|Meta)(Left|Right)$/.test(event.code))return '';
 return [event.ctrlKey?'Ctrl':'',event.altKey?'Alt':'',event.shiftKey?'Shift':'',event.metaKey?'Meta':'',event.code].filter(Boolean).join('+');
}
export function keyLabel(chord:string){return chord.replace(/Key([A-Z])/g,'$1').replace(/Digit(\d)/g,'$1').replace('ArrowLeft','←').replace('ArrowRight','→').replace('ArrowUp','↑').replace('ArrowDown','↓').replace('Space','Space').replaceAll('+',' + ');}
export function padLabel(binding:string[][]){return binding.map(chord=>chord.map(token=>{const [kind,index,sign]=token.split(':');return kind==='button'?`B${Number(index)+1}`:tr('축 {0}{1}',[Number(index)+1,sign==='-1'?'−':'+']);}).join(' + ')).join(' / ');}
export function padTokens(pad:Pick<Gamepad,'buttons'|'axes'>){
 const tokens=pad.buttons.flatMap((b,i)=>b.pressed?[`button:${i}`]:[]);
 pad.axes.forEach((value,i)=>{if(Math.abs(value)>.65)tokens.push(`axis:${i}:${value<0?-1:1}`);});
 return tokens;
}
export function padActive(binding:string[][],tokens:string[]){return binding.some(chord=>chord.length>0&&chord.every(token=>tokens.includes(token)));}
export function activePadControls(bindings:PadBindings,tokens:string[]){
 const matches=controls.flatMap(({id})=>bindings[id].filter(chord=>padActive([chord],tokens)).map(chord=>({id,chord})));
 return matches.filter(match=>!matches.some(other=>other.id!==match.id&&other.chord.length>match.chord.length&&match.chord.every(token=>other.chord.includes(token)))).map(match=>match.id);
}
export function validKeyboard(value:unknown):value is KeyboardBindings{return Boolean(value&&typeof value==='object'&&controls.every(({id})=>typeof (value as KeyboardBindings)[id]==='string'&&/^(Ctrl\+)?(Alt\+)?(Shift\+)?(Meta\+)?[A-Za-z][A-Za-z0-9]*$/.test((value as KeyboardBindings)[id])));}
export function validPad(value:unknown):value is PadBindings{return Boolean(value&&typeof value==='object'&&controls.every(({id})=>{const bindings=(value as PadBindings)[id];return Array.isArray(bindings)&&bindings.length>0&&bindings.length<=4&&bindings.every(chord=>Array.isArray(chord)&&chord.length>0&&chord.length<=16&&chord.every(token=>typeof token==='string'&&/^(button:\d{1,2}|axis:\d{1,2}:-?1)$/.test(token)));}));}
