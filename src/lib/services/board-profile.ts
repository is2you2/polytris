export const MIN_PLAY_ROWS=24;
export const MAX_PLAY_ROWS=32;
export const boardMargin=8;
export function sidebarWidth(width:number){return Math.min(128,Math.max(76,Math.floor(width*.26)));}
/** Select once at match start. Resizing never removes occupied rows or changes a live match. */
export function chooseBoardRows(width:number,height:number,versus=false){
 const panel=versus&&width>height&&width>=400?Math.floor(width/2):width;
 const availableHeight=height-boardMargin*2,availableWidth=panel-boardMargin*2-sidebarWidth(panel)-8;
 const preferred=Math.max(MIN_PLAY_ROWS,Math.min(MAX_PLAY_ROWS,Math.floor(availableHeight/18)));
 let selected=MIN_PLAY_ROWS,best=-Infinity;
 for(let rows=MIN_PLAY_ROWS;rows<=MAX_PLAY_ROWS;rows++){
  const cell=Math.max(1,Math.floor(Math.min(availableWidth/10,availableHeight/rows)));
  const value=cell*rows/availableHeight-Math.abs(rows-preferred)*.006;
  if(value>best){best=value;selected=rows;}
 }
 return selected;
}
