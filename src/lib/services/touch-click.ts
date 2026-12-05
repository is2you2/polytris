/** iOS may dispatch a zero-detail compatibility click after a handled pointer tap. */
export function createTouchClickGuard(){
 const recent=new Map<string,number>();
 return {pointer(control:string,now:number){recent.set(control,now);},allow(control:string,detail:number,now:number){return detail===0&&now-(recent.get(control)??-Infinity)>750;}};
}
