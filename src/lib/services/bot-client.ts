import { planBot, type BotLevel, type BotPlan } from './bot-planner.ts';
import type { GameState, Shape } from './game-rules.ts';
/** Copy the small planning inputs, excluding reactive proxies, trophy history and effects. */
function snapshot(state:GameState):GameState{
 const shape=(s:Shape)=>({color:s.color,garbage:s.garbage,attackFrom:s.attackFrom,attackExperience:s.attackExperience,cells:s.cells.map(c=>({...c}))});
 return {...state,board:state.board.map(row=>[...row]),active:{...shape(state.active),x:state.active.x,y:state.active.y},next:state.next.map(shape),incoming:state.incoming.map(shape),held:null,bag:[...state.bag],collection:{maxCells:state.collection.maxCells,shapes:[]},lastEvent:null,attackEvent:null};
}
export function createBotClient(){
 let worker:Worker|undefined,serial=0,disposed=false;
 const pending=new Map<number,(plan:BotPlan|null)=>void>();
 function fallback(){worker?.terminate();worker=undefined;for(const resolve of pending.values())resolve(null);pending.clear();}
 try{worker=new Worker(new URL('./bot.worker.ts',import.meta.url),{type:'module'});worker.onmessage=event=>{const resolve=pending.get(event.data.id);pending.delete(event.data.id);resolve?.(event.data.plan);};worker.onerror=fallback;}catch{/* Bounded fallback below. */}
 return {
  request(state:GameState,level:BotLevel):Promise<BotPlan|null>{
   if(disposed)return Promise.resolve(null);
   const input=snapshot(state);
   if(!worker)return new Promise(resolve=>setTimeout(()=>resolve(disposed?null:planBot(input,level,80)),0));
   const id=++serial;
   return new Promise(resolve=>{pending.set(id,resolve);try{worker!.postMessage({id,state:input,level});}catch{pending.delete(id);resolve(null);}});
  },
  dispose(){disposed=true;fallback();}
 };
}
