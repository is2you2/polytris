import { controls, keyboardChord, padTokens, activePadControls, type KeyboardBindings } from './control-bindings.ts';
import { MAX_LOCAL_PLAYERS,type LocalPlayerControls } from './local-controls.ts';
import type { ControllerButton, ControllerMessage } from './controller-input.ts';
type Config={keyboards:KeyboardBindings[];players:LocalPlayerControls[]};
/** Input ownership lives here, independently of DOM, transport and game rules. */
export function createLocalInput(config:()=>Config,send:(player:number,message:ControllerMessage)=>void,requestedCount:()=>number=()=>1){
 const count=()=>Math.max(1,Math.min(MAX_LOCAL_PLAYERS,Math.floor(requestedCount())||1));
 const sources=new Map<string,{player:number;button:ControllerButton;chord?:string}>();let signature='';
 function release(source:string){const entry=sources.get(source);if(!entry)return;sources.delete(source);send(entry.player,{type:'release',source,button:entry.button});}
 function releaseAll(){const players=new Set([...sources.values()].map(s=>s.player));for(let i=0;i<count();i++)players.add(i);sources.clear();for(const i of players)send(i,{type:'releaseAll'});}
 function sync(){const next=JSON.stringify([config(),count()]);if(next!==signature){releaseAll();signature=next;}}
 function press(player:number,source:string,button:ControllerButton,chord?:string){if(!Number.isInteger(player)||player<0||player>=count()||sources.has(source))return;sources.set(source,{player,button,chord});send(player,{type:'press',source,button});}
 return {
  press,release,releaseAll,sync,
  buttons(player:number){return new Set([...sources.values()].filter(s=>s.player===player).map(s=>s.button));},
  keydown(event:KeyboardEvent){
   sync();const chord=keyboardChord(event),{players,keyboards}=config();let handled=false;
   for(let player=0;player<count();player++){
    const slot=players[player]?.keyboard;if(slot===null||slot===undefined)continue;
    const button=controls.find(c=>keyboards[slot][c.id]===chord)?.id;
    if(button){handled=true;if(!event.repeat)press(player,`key-${event.code}`,button,chord);}
   }
   if(!handled&&players[0]?.keyboard!==null&&['Escape','Tab'].includes(event.code)){
    handled=true;if(!event.repeat)press(0,`key-${event.code}`,event.code==='Escape'?'start':event.shiftKey?'up':'down');
   }
   if(handled)event.preventDefault();
  },
  keyup(event:Pick<KeyboardEvent,'code'>){release(`key-${event.code}`);if(/^(Control|Alt|Shift|Meta)/.test(event.code)){const modifier=event.code.replace(/(Left|Right)$/,'').replace('Control','Ctrl');for(const [source,entry] of [...sources])if(entry.chord?.split('+').includes(modifier))release(source);}},
  poll(pads:readonly (Gamepad|null)[]){
   sync();const {players}=config();const active=new Set<string>();
   for(let player=0;player<count();player++){
    const assigned=players[player];if(!assigned||assigned.gamepad===null)continue;
    const selected=pads.filter(p=>p?.connected&&(assigned.gamepad===-1?!players.some((other,i)=>i!==player&&other.gamepad===p.index):p.index===assigned.gamepad));
    for(const pad of selected)if(pad)for(const button of activePadControls(assigned.bindings,padTokens(pad))){const source=`pad-${pad.index}-${button}`;active.add(source);press(player,source,button);}
   }
   for(const source of [...sources.keys()])if(source.startsWith('pad-')&&!active.has(source))release(source);
  }
 };
}
