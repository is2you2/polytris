export const DEMO_IDLE_MS=30_000;
export type DemoMode='single'|'versus';
/** Idle time belongs only to the visible title screen. */
export function createAttractMode(now:number,delay=DEMO_IDLE_MS){
 let lastActivity=now,mode:DemoMode|null=null,round=0;
 return {
  tick(time:number){if(mode===null&&time-lastActivity>=delay)mode=round++%2===0?'single':'versus';return mode;},
  activity(time:number){const wasActive=mode!==null;mode=null;lastActivity=time;return wasActive;}
 };
}
