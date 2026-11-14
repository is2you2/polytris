import type { Shape } from './game-rules.js';
import { validBlock, blockColors } from './block-collection.ts';
export type ScoreDetails={lines:number;combo:number;level:number;block?:Shape};
/** 8 header int32s + at most 10 row masks, comfortably inside Steam's 64-int32 details limit. */
export function encodeDetails(record:ScoreDetails):number[]{
 if(!record.block)return [1,record.lines,record.combo,record.level];
 if(!validBlock(record.block))throw new Error('Invalid leaderboard block');
 const b=record.block,width=Math.max(...b.cells.map(c=>c.x))+1,height=Math.max(...b.cells.map(c=>c.y))+1;
 const rows=Array<number>(height).fill(0);for(const c of b.cells)rows[c.y]|=1<<c.x;
 return [2,record.lines,record.combo,record.level,b.cells.length,width,height,blockColors.indexOf(b.color as typeof blockColors[number]),...rows];
}
export function decodeDetails(details:number[]):ScoreDetails|null{
 if(!Array.isArray(details)||details.length<4||details.length>64||!details.every(n=>Number.isInteger(n)&&n>=-2147483648&&n<=2147483647))return null;
 const [version,lines,combo,level]=details;
 if(lines<0||combo<0||level<1)return null;
 if(version===1)return details.length===4?{lines,combo,level}:null;
 if(version!==2||details.length<9)return null;
 const [, , , ,count,width,height,color]=details;
 if(width<1||width>10||height<1||height>10||count<4||count>20||color<0||color>=blockColors.length||details.length!==8+height)return null;
 const cells=[];
 for(let y=0;y<height;y++){
  const mask=details[8+y];if(mask<0||mask>=(1<<width))return null;
  for(let x=0;x<width;x++)if(mask&(1<<x))cells.push({x,y});
 }
 const block:Shape={cells,color:blockColors[color]};
 if(cells.length!==count||!validBlock(block)||Math.max(...cells.map(c=>c.x))+1!==width||Math.max(...cells.map(c=>c.y))+1!==height)return null;
 return {lines,combo,level,block};
}
