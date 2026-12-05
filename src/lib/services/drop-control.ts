import type {Action,GameState} from './game-rules.ts';
/** A forced commit must never accidentally drop the next piece too. */
export function forcePlayerDrop(player:{readonly state:GameState;act:(action:Action)=>void;forceDrop?:()=>void}){
 if(player.forceDrop){player.forceDrop();return;}
 const piece=player.state.pieces;player.act('drop');
 if(player.state.status==='running'&&player.state.pieces===piece)player.act('drop');
}
