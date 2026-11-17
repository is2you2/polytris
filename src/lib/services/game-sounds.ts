import type { Action, GameState } from './game-rules.ts';
export type SoundCue={kind:'move'|'rotate'|'hold'|'land'|'clear'|'combo'|'attack'|'pause'|'resume'|'start'|'win'|'lose'|'draw';value?:number};
/** Only accepted state changes produce sound. Gravity steps and blocked input stay quiet. */
export function transitionSounds(before:GameState,after:GameState,action?:Action):SoundCue[]{
 const cues:SoundCue[]=[];
 if(before===after)return cues;
 if(before.status==='running'&&after.status==='paused')cues.push({kind:'pause'});
 if(before.status==='paused'&&after.status==='running')cues.push({kind:'resume'});
 if(before.status==='running'&&action==='hold'&&!before.holdUsed&&after.holdUsed)cues.push({kind:'hold'});
 if(before.pieces!==after.pieces){
  cues.push({kind:'land'});
  if(after.lines>before.lines){
   cues.push({kind:'clear',value:after.lastClear});
   if(after.chain>1)cues.push({kind:'combo',value:after.combo});
  }
 }else if(before.status==='running'&&after.status==='running'){
  if((action==='left'||action==='right'||action==='down')&&(before.active.x!==after.active.x||before.active.y!==after.active.y))cues.push({kind:'move'});
  if((action==='rotate'||action==='rotateBack')&&before.active.cells!==after.active.cells)cues.push({kind:'rotate'});
 }
 if(before.status!=='over'&&after.status==='over'&&after.mode==='single')cues.push({kind:'lose'});
 return cues;
}
