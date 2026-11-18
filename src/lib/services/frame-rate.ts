/** Drop excess frames; preserve cadence without queuing work or replaying missed frames. */
export function createFrameRateLimit(fps:number){
 const interval=1000/fps;
 let next:number|undefined;
 return {
  accept(now=performance.now()){
   if(next===undefined){next=now+interval;return true;}
   if(now+0.01<next)return false;
   // Keep the clock phase across normal scheduler jitter. After a stall, do not
   // accumulate permits that would release a burst of old frames.
   next=Math.max(next+interval,now+interval/2);return true;
  },
  reset(){next=undefined;}
 };
}
