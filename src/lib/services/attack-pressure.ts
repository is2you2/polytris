import type { GameState } from './game-rules.ts';
export const ATTACK_PRESSURE_MS=3000;
export const ATTACK_PRESSURE_LIMIT=2;
export type AttackPressure={queued:number;limit:number;remainingMs:number|null};
export function createAttackPressure(limit=ATTACK_PRESSURE_LIMIT){
 if(!Number.isInteger(limit)||limit<2||limit>4)throw new RangeError('Invalid pressure threshold');
 let remainingMs:number|null=null,queued=0,lastPiece:number|undefined;
 function sync(state:GameState){
  const placed=lastPiece!==undefined&&lastPiece!==state.pieces;lastPiece=state.pieces;queued=state.incoming.length;
  if(state.status==='over'||queued<limit)remainingMs=null;else if(remainingMs===null||placed)remainingMs=ATTACK_PRESSURE_MS;
 }
 return {
  get state():AttackPressure{return {queued,limit,remainingMs};},
  sync,
  tick(state:GameState,elapsed:number){sync(state);if(state.status!=='running'||remainingMs===null||!Number.isFinite(elapsed)||elapsed<=0)return false;remainingMs=Math.max(0,remainingMs-elapsed);return remainingMs===0;},
  afterDrop(state:GameState){remainingMs=null;sync(state);}
 };
}
