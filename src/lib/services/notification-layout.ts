import type { Rect } from './canvas-layout.ts';
export type NotificationSlots={pressure:Rect|null;attack:Rect|null;combo:Rect|null};
/** Alerts occupy only the gutter, never the playable cells. Simultaneous alerts share its height. */
export function notificationSlots(rail:Rect,active:{pressure:boolean;attack:boolean;combo:boolean}):NotificationSlots{
 const result:NotificationSlots={pressure:null,attack:null,combo:null};
 const list=([{id:'pressure',height:52},{id:'attack',height:rail.width<48?44:rail.width<100?80:56},{id:'combo',height:rail.width<88?64:60}] as const).filter(item=>active[item.id]);
 if(!list.length)return result;
 const gap=4,space=Math.max(1,rail.height-gap*(list.length-1)),scale=Math.min(1,space/list.reduce((sum,item)=>sum+item.height,0));let y=rail.y;
 for(const item of list){const height=Math.max(1,Math.floor(item.height*scale));result[item.id]={x:rail.x,y,width:rail.width,height};y+=height+gap;}
 return result;
}
