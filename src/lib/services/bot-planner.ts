import { act, clearRows, dimensions, fits, ghostY, previewQueue, WIDTH, type Action, type GameState, type Piece } from './game-rules.ts';
export type BotLevel='easy'|'normal'|'hard';
export const botProfiles={easy:{delayMs:1100,lookahead:0,beam:1,choice:2},normal:{delayMs:650,lookahead:0,beam:1,choice:0},hard:{delayMs:350,lookahead:1,beam:4,choice:0}} as const;
export type BotPlan={actions:Action[];score:number;placements:number;nodes:number;searches:number;truncated:boolean};
type Candidate={piece:Piece;board:string[][];cleared:number;score:number;actions:Action[]};
type Node={state:GameState;orientation:number;parent:number;action:Action|null};
function boardValue(board:string[][],cleared:number,combo:number){
 const heights=Array<number>(board[0].length).fill(0);let holes=0,covered=0;
 for(let x=0;x<board[0].length;x++){let above=0;for(let y=0;y<board.length;y++){if(board[y][x]){if(!heights[x])heights[x]=board.length-y;above++;}else if(above){holes++;covered+=above;}}}
 const total=heights.reduce((a,b)=>a+b,0),peak=Math.max(...heights);
 const roughness=heights.slice(1).reduce((sum,h,i)=>sum+Math.abs(h-heights[i]),0);
 return cleared*cleared*18+(cleared?combo*4:0)-holes*32-covered*1.2-total*.85-roughness*2.5-peak*peak*.6;
}
function spawnNext(state:GameState,candidate:Candidate):GameState{
 const shape=previewQueue(state)[0];
 const active={...shape,x:Math.floor((state.board[0].length-dimensions(shape.cells).width)/2),y:0};
 return {...state,board:candidate.board,active,incoming:state.incoming.length?state.incoming.slice(1):state.incoming,next:state.incoming.length?state.next:state.next.slice(1),lines:state.lines+candidate.cleared,combo:candidate.cleared?state.combo+candidate.cleared:0,status:fits(candidate.board,active)?'running':'over'};
}
/** Prototype: exact input transitions, including kicks, descents and both rotation directions.
 * No hold, elapsed gravity, or opponent model yet. Never consumes gameplay randomness.
 * Run outside the UI thread when wiring the bot into a match.
 */
function placements(state:GameState,maxNodes:number){
 const nodes:Node[]=[{state,orientation:0,parent:-1,action:null}],visited=new Set<string>(),landings=new Set<string>();
 const candidates:Candidate[]=[];
 // Symmetrical orientations share a key; arbitrary polyominoes still have at most four rotations.
 let rotated=state.active.cells;
 const orientationKeys:string[]=[];
 for(let i=0;i<4;i++){
  orientationKeys.push(rotated.map(c=>`${c.x},${c.y}`).sort().join(';'));
  const turned=rotated.map(c=>({x:-c.y,y:c.x})),minX=Math.min(...turned.map(c=>c.x)),minY=Math.min(...turned.map(c=>c.y));
  rotated=turned.map(c=>({x:c.x-minX,y:c.y-minY}));
 }
 const key=(piece:Piece,orientation:number)=>`${orientationKeys.indexOf(orientationKeys[orientation])}:${piece.x}:${piece.y}`;
 visited.add(key(state.active,0));
 let cursor=0;
 for(;cursor<nodes.length&&cursor<maxNodes;cursor++){
  const node=nodes[cursor],current=node.state;
  const y=ghostY(current),landing={...current.active,y};
  const landingKey=key(landing,node.orientation);
  if(!landings.has(landingKey)&&landing.cells.every(c=>c.y+y>=0)){
   landings.add(landingKey);
   const board=current.board.map(row=>[...row]);
   for(const c of landing.cells)board[y+c.y][landing.x+c.x]=landing.color;
   const cleared=clearRows(board),actions:Action[]=[];
   for(let i=cursor;nodes[i].parent!==-1;i=nodes[i].parent)actions.push(nodes[i].action!);
   actions.reverse();actions.push('drop');
   const candidate:Candidate={piece:landing,board:cleared.board,cleared:cleared.count,score:boardValue(cleared.board,cleared.count,cleared.count?state.combo+cleared.count:0),actions};
   if(spawnNext(state,candidate).status==='over')candidate.score-=1_000_000;
   candidates.push(candidate);
  }
  for(const action of ['left','right','rotate','rotateBack','down'] as const){
   const next=act(current,action,()=>.5);if(next===current)continue;
   const orientation=(node.orientation+(action==='rotate'?1:action==='rotateBack'?3:0))%4;
   const id=key(next.active,orientation);if(visited.has(id))continue;
   visited.add(id);nodes.push({state:next,orientation,parent:cursor,action});
  }
 }
 candidates.sort((a,b)=>b.score-a.score||a.actions.length-b.actions.length);
 return {candidates,nodes:cursor,truncated:cursor<nodes.length};
}
export function planBot(state:GameState,level:BotLevel='normal',maxNodes=Math.max(1200,(state.board.length+4)*state.board[0].length*4+80)):BotPlan|null{
 if(state.status!=='running'||!fits(state.board,state.active))return null;
 if(!Number.isInteger(maxNodes)||maxNodes<1)throw new RangeError('Invalid search budget');
 const profile=botProfiles[level],first=placements(state,maxNodes);
 if(!first.candidates.length)return null;
 let nodes=first.nodes,searches=1,truncated=first.truncated;
 const shortlist=first.candidates.slice(0,profile.lookahead?profile.beam:Math.max(1,profile.choice+1));
 if(profile.lookahead)for(const candidate of shortlist){
  const future=spawnNext(state,candidate);if(future.status==='over')continue;
  const next=placements(future,maxNodes);nodes+=next.nodes;searches++;truncated ||= next.truncated;
  candidate.score=candidate.score*.35+(next.candidates[0]?.score??-1_000_000)*.65;
 }
 shortlist.sort((a,b)=>b.score-a.score||a.actions.length-b.actions.length);
 const selected=shortlist[Math.min(profile.choice,shortlist.length-1)];
 return {actions:selected.actions,score:selected.score,placements:first.candidates.length,nodes,searches,truncated};
}
