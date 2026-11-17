import type { ControllerButton, ControllerMessage } from './controller-input.ts';
export const REMOTE_BUTTONS:ControllerButton[]=['up','down','left','right','a','b','c','start'];
export const INPUT_LEASE_MS=300;
export const INPUT_BUFFER_LIMIT=512;
export const INPUT_ACTION_MAX_AGE_MS=150;
export type InputSnapshot={type:'input';seq:number;held:number;presses:number[];ages:number[]};
export function validInputSnapshot(value:unknown):value is InputSnapshot{
 if(!value||typeof value!=='object')return false;const p=value as InputSnapshot;
 return p.type==='input'&&Number.isSafeInteger(p.seq)&&p.seq>0&&Number.isInteger(p.held)&&p.held>=0&&p.held<=255&&Array.isArray(p.presses)&&p.presses.length===8&&p.presses.every(n=>Number.isSafeInteger(n)&&n>=0)&&Array.isArray(p.ages)&&p.ages.length===8&&p.ages.every(n=>Number.isFinite(n)&&n>=0&&n<=60000);
}
/** Cumulative press counters preserve short taps; snapshots replace state instead of queuing actions. */
export function createRemoteInputSender(){
 const sources=new Map<string,ControllerButton>(),presses=REMOTE_BUTTONS.map(()=>0),times=REMOTE_BUTTONS.map(()=>0);let seq=0;
 return {
  consume(message:ControllerMessage,now=performance.now()){
   if(message.type==='releaseAll'){sources.clear();return;}
   if(message.type==='release'){sources.delete(message.source);return;}
   if(sources.has(message.source))return;
   if(![...sources.values()].includes(message.button)){const index=REMOTE_BUTTONS.indexOf(message.button);presses[index]++;times[index]=now;}
   sources.set(message.source,message.button);
  },
  snapshot(now=performance.now()):InputSnapshot{return {type:'input',seq:++seq,held:[...sources.values()].reduce((mask,button)=>mask|1<<REMOTE_BUTTONS.indexOf(button),0),presses:[...presses],ages:presses.map((n,i)=>n?Math.max(0,Math.min(60000,now-times[i])):60000)};},
  clear(){sources.clear();}
 };
}
/** One instance per slot generation. Duplicates and out-of-order packets cannot replay an action. */
export function createRemoteInputReceiver(send:(message:ControllerMessage)=>void){
 let sequence=0,lastSeen=-Infinity;const presses=REMOTE_BUTTONS.map(()=>0),held=new Set<ControllerButton>();
 function release(){held.clear();send({type:'releaseAll'});}
 return {
  consume(value:unknown,now:number){
   if(!validInputSnapshot(value)||value.seq<=sequence||value.presses.some((n,i)=>n<presses[i]))return false;
   sequence=value.seq;lastSeen=now;
   REMOTE_BUTTONS.forEach((button,i)=>{
    const source=`remote-${button}`,down=Boolean(value.held&1<<i),fresh=value.presses[i]>presses[i]&&value.ages[i]<=INPUT_ACTION_MAX_AGE_MS;presses[i]=value.presses[i];
    if(held.has(button)&&(!down||fresh)){held.delete(button);send({type:'release',source,button});}
    // Recover held repeatable controls after a lease expires, without replaying drop/hold/start.
    if(fresh||down&&!held.has(button)&&['left','right','b'].includes(button)){
     send({type:'press',source,button});if(down)held.add(button);else send({type:'release',source,button});
    }
   });return true;
  },
  tick(now:number){if(now-lastSeen>INPUT_LEASE_MS&&held.size)release();},
  release
 };
}
