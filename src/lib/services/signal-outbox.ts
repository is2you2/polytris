/** Stay below Ember's per-socket signaling budget when many guests arrive together. */
export function createSignalOutbox(send:(peer:string,event:any)=>void){
 const queue:{peer:string;event:any}[]=[];let tokens=12,last=performance.now(),stopped=false;
 function flush(){if(stopped)return;const now=performance.now();tokens=Math.min(12,tokens+(now-last)*.032);last=now;while(tokens>=1&&queue.length){tokens--;const item=queue.shift()!;send(item.peer,item.event);}}
 const timer=setInterval(flush,25);
 return {send(peer:string,event:any){if(stopped)return;const copy=structuredClone(event);if(event.type==='room-state'){const old=queue.find(item=>item.peer===peer&&item.event.type==='room-state');if(old){old.event=copy;return;}}queue.push({peer,event:copy});flush();},dispose(){stopped=true;clearInterval(timer);queue.length=0;}};
}
