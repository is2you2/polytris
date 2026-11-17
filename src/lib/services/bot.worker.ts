import { planBot, type BotLevel } from './bot-planner.ts';
import type { GameState } from './game-rules.ts';
self.onmessage=(event:MessageEvent<{id:number;state:GameState;level:BotLevel}>)=>{
 const {id,state,level}=event.data;
 try{self.postMessage({id,plan:planBot(state,level)});}catch{self.postMessage({id,plan:null});}
};
