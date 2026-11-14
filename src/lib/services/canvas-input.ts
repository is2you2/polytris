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
 readonly selectionPending?:boolean;
 readonly selectedBlockIndex?:number;
 moveSelection?(direction:number):void;
 selectBlock?(index:number):void;
 confirmSelection?():void;
 act(action:Action):void;
 togglePause():void;
 pause():void;
 restart():void;
};
// Local and future remote messages enter this same host-owned controller.
export function createCanvasInput(game: GamePort, exit:()=>void) {
 const held = new Map<string,{action:Action;next:number}>();
 let menuIndex=0;
 let lastStatus=game.state.status;
 function syncStatus() {
  if(lastStatus!==game.state.status){held.clear();menuIndex=0;lastStatus=game.state.status;}
 }
 function command(command:CanvasCommand) {
  held.clear();
  if(game.selectionPending){
   if(command==='confirm-shape')game.confirmSelection?.();
   else if(command==='previous-shapes')game.selectBlock?.(Math.max(0,(game.selectedBlockIndex??0)-6));
   else if(command==='next-shapes')game.selectBlock?.(Math.min(game.state.collection.shapes.length-1,(game.selectedBlockIndex??0)+6));
   return;
  }
  if(command==='exit')exit();
  else if(command==='restart')game.restart();
  else if(command==='pause'||command==='resume')game.togglePause();
  else if(!['confirm-shape','previous-shapes','next-shapes','pick-shape'].includes(command))game.act(command as Action);
  syncStatus();
 }
 return {
  get menuIndex(){syncStatus();return menuIndex;},
  dispatch(message:InputMessage,now:number){
   syncStatus();
   if(message.type==='releaseAll'){held.clear();return;}
   if(message.type==='release'){held.delete(message.source);return;}
   if(message.type==='command'){command(message.command);return;}
   if(message.type==='navigate'){
    if(game.selectionPending){game.moveSelection?.(message.direction);return;}
    if(game.state.status!=='running'){const count=game.state.status==='paused'?3:2;menuIndex=(menuIndex+message.direction+count)%count;}
    return;
   }
   if(message.type==='confirm'){
    if(game.selectionPending){game.confirmSelection?.();return;}
    if(game.state.status==='running')command('pause');
    else {const choices:CanvasCommand[]=game.state.status==='paused'?['resume','restart','exit']:['restart','exit'];command(choices[menuIndex]);}
    return;
   }
   if(game.state.status!=='running'||held.has(message.source))return;
   game.act(message.action);
   if(['left','right','down'].includes(message.action))held.set(message.source,{action:message.action,next:now+(message.action==='down'?45:160)});
   syncStatus();
  },
  tick(now:number){
   syncStatus();
   if(game.state.status!=='running')return;
   for(const h of held.values())if(now>=h.next){game.act(h.action);h.next=now+(h.action==='down'?45:50);}
   syncStatus();
  },
  blur(){held.clear();game.pause();syncStatus();}
 };
}
