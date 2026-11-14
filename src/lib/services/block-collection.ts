import type { Cell, Shape } from './game-rules.js';
export type BlockCollection={maxCells:number;shapes:Shape[]};
const normalized=(cells:Cell[])=>{
 const x=Math.min(...cells.map(c=>c.x)),y=Math.min(...cells.map(c=>c.y));
 return cells.map(c=>({x:c.x-x,y:c.y-y})).sort((a,b)=>a.y-b.y||a.x-b.x);
};
/** Four rotations only. No reflection is applied, so chiral mirror shapes remain distinct. */
export function shapeKey(cells:Cell[]):string{
 const rotations=[cells,cells.map(c=>({x:-c.y,y:c.x})),cells.map(c=>({x:-c.x,y:-c.y})),cells.map(c=>({x:c.y,y:-c.x}))];
 return rotations.map(c=>normalized(c).map(p=>`${p.x},${p.y}`).join(';')).sort()[0];
}
export function collectBlock(collection:BlockCollection,shape:Shape):BlockCollection{
 const count=shape.cells.length;
 if(count<collection.maxCells)return collection;
 const cells=normalized(shape.cells),copy:Shape={cells,color:shape.color,...(shape.garbage?{garbage:true}:{})};
 if(count>collection.maxCells)return {maxCells:count,shapes:[copy]};
 const key=shapeKey(cells);
 if(collection.shapes.some(s=>shapeKey(s.cells)===key))return collection;
 return {maxCells:count,shapes:[...collection.shapes,copy]};
}
export const blockColors=['mint','purple','orange','blue','pink','yellow','cyan','garbage'] as const;
export function validBlock(value:unknown):value is Shape{
 if(!value||typeof value!=='object')return false;
 const shape=value as Partial<Shape>;
 if(typeof shape.color!=='string'||!blockColors.includes(shape.color as typeof blockColors[number])||!Array.isArray(shape.cells)||shape.cells.length<4||shape.cells.length>20)return false;
 if(!shape.cells.every(c=>c&&Number.isInteger(c.x)&&Number.isInteger(c.y)&&c.x>=0&&c.x<10&&c.y>=0&&c.y<10))return false;
 const keys=new Set(shape.cells.map(c=>`${c.x},${c.y}`));
 if(keys.size!==shape.cells.length||Math.min(...shape.cells.map(c=>c.x))!==0||Math.min(...shape.cells.map(c=>c.y))!==0)return false;
 const reached=new Set<string>(),queue=[shape.cells[0]];
 while(queue.length){const c=queue.pop()!,key=`${c.x},${c.y}`;if(reached.has(key))continue;reached.add(key);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const next={x:c.x+dx,y:c.y+dy};if(keys.has(`${next.x},${next.y}`)&&!reached.has(`${next.x},${next.y}`))queue.push(next);}}
 return reached.size===shape.cells.length;
}
