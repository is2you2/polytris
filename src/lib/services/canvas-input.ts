import type { Action, GameState } from './game-rules.js';
import type { CanvasCommand } from './canvas-layout.js';
export type InputMessage =
 | { type:'press'; source:string; action:Action }
 | { type:'release'; source:string }
 | { type:'releaseAll' }
 | { type:'command'; command:CanvasCommand }
 | { type:'navigate'; direction:number }
 | { type:'confirm' };
export type GamePort = {
 readonly state: GameState;
 act(action:Action):void;
 togglePause():void;
 pause():void;
 restart():void;
};
// Local and future remote messages enter this same host-owned controller.
export function createCanvasInput(game: GamePort, exit:()=>void) {
 const held = new Map<string,{action:Action;next:number}>();
 const pulses = new Map<Action,number>();
 let menuIndex=0;
 let lastStatus=game.state.status;
 function syncStatus() {
  if(lastStatus!==game.state.status){held.clear();menuIndex=0;lastStatus=game.state.status;}
 }
 function command(command:CanvasCommand) {
  held.clear();
  if(command==='exit')exit();
  else if(command==='restart')game.restart();
  else if(command==='pause'||command==='resume')game.togglePause();
  else game.act(command);
  syncStatus();
 }
 return {
  get menuIndex(){syncStatus();return menuIndex;},
  activeActions(now:number){return new Set([...held.values()].map(h=>h.action).concat([...pulses].filter(([,until])=>until>now).map(([action])=>action)));},
  dispatch(message:InputMessage,now:number){
   syncStatus();
   if(message.type==='releaseAll'){held.clear();pulses.clear();return;}
   if(message.type==='release'){held.delete(message.source);return;}
   if(message.type==='command'){command(message.command);return;}
   if(message.type==='navigate'){
    if(game.state.status!=='running'){const count=game.state.status==='paused'?3:2;menuIndex=(menuIndex+message.direction+count)%count;}
    return;
   }
   if(message.type==='confirm'){
    if(game.state.status==='running')command('pause');
    else {const choices:CanvasCommand[]=game.state.status==='paused'?['resume','restart','exit']:['restart','exit'];command(choices[menuIndex]);}
    return;
   }
   if(game.state.status!=='running'||held.has(message.source))return;
   game.act(message.action);pulses.set(message.action,now+120);
   if(['left','right','down'].includes(message.action))held.set(message.source,{action:message.action,next:now+(message.action==='down'?45:160)});
   syncStatus();
  },
  tick(now:number){
   syncStatus();
   if(game.state.status!=='running')return;
   for(const h of held.values())if(now>=h.next){game.act(h.action);h.next=now+(h.action==='down'?45:50);}
   syncStatus();
  },
  blur(){held.clear();pulses.clear();game.pause();syncStatus();}
 };
}
