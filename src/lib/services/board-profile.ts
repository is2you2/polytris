export const MIN_PLAY_ROWS=24;
export const MAX_PLAY_ROWS=32;
export const boardMargin=8;
export function sidebarWidth(width:number){return Math.min(128,Math.max(76,Math.floor(width*.26)));}
export function minimumGutter(width:number){return width<180?16:width<220?20:width<380?32:52;}
export function centredBoardSpace(width:number){return width-2*(boardMargin+6+minimumGutter(width));}
/** Select once at match start. Resizing never removes occupied rows or changes a live match. */
export function chooseBoardRows(width:number,height:number,_versus=false,columns=10){
 const availableHeight=height-boardMargin*2,availableWidth=centredBoardSpace(width);
 const preferred=Math.max(MIN_PLAY_ROWS,Math.min(MAX_PLAY_ROWS,Math.floor(availableHeight/18)));
 let selected=MIN_PLAY_ROWS,best=-Infinity;
 for(let rows=MIN_PLAY_ROWS;rows<=MAX_PLAY_ROWS;rows++){
  const cell=Math.max(1,Math.floor(Math.min(availableWidth/columns,availableHeight/rows)));
  const value=cell*rows/availableHeight-Math.abs(rows-preferred)*.006;
  if(value>best){best=value;selected=rows;}
 }
 return selected;
}
