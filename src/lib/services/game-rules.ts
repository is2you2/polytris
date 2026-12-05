import { collectBlock, type BlockCollection } from './block-collection.ts';
import { seededRandom, mixSeed } from './game-random.ts';

// Rendering- and transport-independent rules, shared by future multiplayer modes.
export const WIDTH = 10;
export const HEIGHT = 20;
export const FALL_MS = 800;
export const LOCK_MS = 450;
export type Cell = { x: number; y: number };
export type Shape = { cells: Cell[]; color: string; garbage?: boolean; attackFrom?:number;attackExperience?:number };
export type ClearEvent = { id:number; rows:{y:number;colors:string[]}[]; count:number; combo:number; chain:number; scoreGain:number; levelBefore:number; levelAfter:number; attackCells:number;experienceGain?:number };
/** cells is the base size; the coordinator adds the recipient level bonus on delivery. */
export type AttackEvent={id:number;lines:number;combo:number;cells:number};
export type GameOptions = { mode?:'single'|'versus'|'coop'; seed?:number; rows?:number; legacy?:boolean };
export const XP_PER_LINE = 2;
export const XP_PER_LEVEL = 10;
export const MAX_GARBAGE_CELLS = 20;
export const VERSUS_PIECES_PER_LEVEL = 12;
export type Piece = Shape & { x: number; y: number; spawnCells?: Cell[] };
export type GameState = {
 legacy?:boolean;
 dropPending?:boolean;
 dropDepth?:number;
 experienceShift:number;
 experienceBonus?:number;
 board: string[][];
 collection:BlockCollection;
 active: Piece;
 next: Shape[];
 incoming: Shape[];
 mode:'single'|'versus'|'coop';
 seed:number;
 nextBaseIndex:number;
 chain:number;
 lastEvent:ClearEvent|null;
 attackEvent?:AttackEvent|null;
 held: Shape | null;
 holdUsed: boolean;
 bag: number[];
 status: 'running' | 'paused' | 'over';
 lines: number;
 score: number;
 combo: number;
 bestCombo: number;
 pieces: number;
 lastClear: number;
 fallMs: number;
 lockMs: number;
 lockResets: number;
};
export type Action = 'left' | 'right' | 'down' | 'rotate' | 'rotateBack' | 'drop' | 'hold';
export type Random = () => number;
const colors = ['mint', 'purple', 'orange', 'blue', 'pink', 'yellow', 'cyan'];
const tetrominoes = [
 [[0,0],[1,0],[2,0],[3,0]],
 [[0,0],[1,0],[0,1],[1,1]],
 [[1,0],[0,1],[1,1],[2,1]],
 [[1,0],[2,0],[0,1],[1,1]],
 [[0,0],[1,0],[1,1],[2,1]],
 [[0,0],[0,1],[1,1],[2,1]],
 [[2,0],[0,1],[1,1],[2,1]]
];
export function difficulty(lines: number,mode:'single'|'versus'|'coop'='single',shift=0,bonus=0,legacy=false) {
 const experience = Math.max(0,lines * XP_PER_LINE+bonus+(mode==='versus'?shift:0));
 const level = 1 + Math.floor(experience / XP_PER_LEVEL);
 const progress = experience % XP_PER_LEVEL / XP_PER_LEVEL;
 return { level, maxCells: legacy?4:Math.min(12, level + 3), complexChance: legacy?0:Math.min(.45, (level - 1) * .08), remaining: Math.ceil((XP_PER_LEVEL - experience % XP_PER_LEVEL) / XP_PER_LINE), experience, progress };
}
export function gameDifficulty(state:Pick<GameState,'lines'|'mode'|'experienceShift'|'experienceBonus'|'legacy'>){return difficulty(state.lines,state.mode,state.experienceShift??0,state.experienceBonus??0,Boolean(state.legacy));}
/** Legacy escalates gravity; regular Polytris deliberately keeps its relaxed speed. */
export function fallInterval(state:Pick<GameState,'lines'|'mode'|'experienceShift'|'experienceBonus'|'legacy'>){return state.legacy?Math.max(80,FALL_MS*.85**(gameDifficulty(state).level-1)):FALL_MS;}
/** Base 2 XP/line, +50% per extra simultaneous line, +25% per prior combo line. */
export function clearExperience(cleared:number,combo:number){
 if(cleared<=0)return 0;
 return cleared*XP_PER_LINE*(1+.5*(cleared-1)+.25*Math.max(0,combo-cleared));
}
/** A successful attack passes half of ALL currently held XP, including received XP. */
export function attackExperience(sender:GameState,receiver:GameState,cells:number){
 if(sender.mode!=='versus'||receiver.mode!=='versus'||sender.status==='over'||receiver.status==='over'||cells<4)return 0;
 return gameDifficulty(sender).experience/2;
}
export function adjustExperience(state:GameState,delta:number):GameState{
 if(state.mode!=='versus'||!Number.isFinite(delta))return state;
 const shift=Math.max(-(state.lines*XP_PER_LINE+(state.experienceBonus??0)),(state.experienceShift??0)+delta);
 return shift===(state.experienceShift??0)?state:{...state,experienceShift:shift};
}
export function normalize(cells: Cell[]): Cell[] {
 const minX = Math.min(...cells.map(c => c.x));
 const minY = Math.min(...cells.map(c => c.y));
 return cells.map(c => ({ x: c.x - minX, y: c.y - minY }));
}
export function dimensions(cells: Cell[]) {
 return { width: Math.max(...cells.map(c => c.x)) + 1, height: Math.max(...cells.map(c => c.y)) + 1 };
}
export function rotate(cells: Cell[], clockwise = true): Cell[] {
 return normalize(cells.map(c => clockwise ? { x: -c.y, y: c.x } : { x: c.y, y: -c.x }));
}
// Each added cell touches an existing cell; no disconnected or duplicate squares.
export function complexShape(size: number, random: Random): Shape {
 const cells: Cell[] = [{ x: 0, y: 0 }];
 while (cells.length < size) {
  const frontier = new Map<string, Cell>();
  for (const cell of cells) for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
   const candidate = { x: cell.x + dx, y: cell.y + dy };
   const spread = dimensions(normalize([...cells, candidate]));
   if (spread.width <= WIDTH && spread.height <= WIDTH && !cells.some(c => c.x === candidate.x && c.y === candidate.y)) frontier.set(`${candidate.x},${candidate.y}`, candidate);
  }
  const choices = [...frontier.values()];
  cells.push(choices[Math.floor(random() * choices.length)]);
 }
 return { cells: normalize(cells), color: colors[(size - 2) % colors.length] };
}
export function draw(lines: number, bag: number[], random: Random,mode:'single'|'versus'|'coop'='single',bonus=0,legacy=false): { shape: Shape; bag: number[] } {
 const { maxCells, complexChance } = difficulty(lines,mode,0,bonus,legacy);
 if (maxCells > 4 && random() < complexChance) {
  // Smaller additions are more common; 4-cell pieces always remain the majority.
  let size = 5;
  while (size < maxCells && random() < .45) size++;
  return { shape: complexShape(size, random), bag };
 }
 if (!bag.length) {
  bag = [0,1,2,3,4,5,6];
  for (let i = bag.length - 1; i > 0; i--) {
   const j = Math.floor(random() * (i + 1));
   [bag[i], bag[j]] = [bag[j], bag[i]];
  }
 }
 const [index, ...rest] = bag;
 return { shape: { cells: tetrominoes[index].map(([x,y]) => ({ x,y })), color: colors[index] }, bag: rest };
}
function spawn(shape: Shape): Piece {
 return { ...shape, spawnCells: shape.cells, x: Math.floor((WIDTH - dimensions(shape.cells).width) / 2), y: 0 };
}
/** Seed + base index fix the random roll; effective XP controls its complexity tier. */
export function versusPieceAt(seed:number,index:number,experience?:number,legacy=false):Shape {
 const random=seededRandom(mixSeed(seed,index));
 const lines=Math.floor(index/VERSUS_PIECES_PER_LEVEL)*(XP_PER_LEVEL/XP_PER_LINE);
 const diff=difficulty(experience===undefined?lines:experience/XP_PER_LINE,'versus',0,0,legacy);
 if(diff.maxCells>4 && random()<diff.complexChance){
  let size=5;while(size<diff.maxCells&&random()<.45)size++;
  return complexShape(size,random);
 }
 const bag=[0,1,2,3,4,5,6],shuffle=seededRandom(mixSeed(seed,Math.floor(index/7)+0x100000));
 for(let i=6;i>0;i--){const j=Math.floor(shuffle()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];}
 const choice=bag[index%7];
 return {cells:tetrominoes[choice].map(([x,y])=>({x,y})),color:colors[choice]};
}
export function newGame(source:Random|GameOptions = Math.random):GameState {
 const options=typeof source==='function'?{}:source;
 const mode=options.mode??'single';
 const rows=options.rows??HEIGHT;
 if(!Number.isInteger(rows)||rows<HEIGHT||rows>32)throw new RangeError('Board rows must be between 20 and 32');
 const seed=(options.seed??Math.floor(Math.random()*4294967296))>>>0;
 const random=typeof source==='function'?source:seededRandom(seed);
 let bag:number[]=[];const shapes:Shape[]=[];
 for(let i=0;i<4;i++){
  if(mode==='versus')shapes.push(versusPieceAt(seed,i,undefined,options.legacy));
  else {const drawn=draw(0,bag,random,mode,0,options.legacy);bag=drawn.bag;shapes.push(drawn.shape);}
 }
 return { legacy:Boolean(options.legacy),experienceShift:0,experienceBonus:0,collection:collectBlock({maxCells:4,shapes:[]},shapes[0]),board:Array.from({length:rows},()=>Array<string>(WIDTH).fill('')),active:spawn(shapes[0]),next:shapes.slice(1),incoming:[],mode,seed,nextBaseIndex:4,chain:0,lastEvent:null,attackEvent:null,held:null,holdUsed:false,dropPending:false,dropDepth:undefined,bag,status:'running',lines:0,score:0,combo:0,bestCombo:0,pieces:0,lastClear:0,fallMs:0,lockMs:0,lockResets:0 };
}
function takeNext(state:GameState,lines:number,random:Random){
 if(state.incoming.length)return {active:spawn(state.incoming[0]),incoming:state.incoming.slice(1),next:state.next,bag:state.bag,nextBaseIndex:state.nextBaseIndex};
 const drawn=state.mode==='versus'?{shape:versusPieceAt(state.seed,state.nextBaseIndex,difficulty(lines,state.mode,state.experienceShift??0,state.experienceBonus??0).experience,state.legacy),bag:state.bag}:draw(lines,state.bag,random,state.mode,state.experienceBonus??0,state.legacy);
 return {active:spawn(state.next[0]),incoming:state.incoming,next:[...state.next.slice(1),drawn.shape],bag:drawn.bag,nextBaseIndex:state.nextBaseIndex+1};
}
export function previewQueue(state:GameState):Shape[]{return [...state.incoming,...state.next].slice(0,3);}
/** Called once on a broken streak. A lone single never attacks; existing combo counts cleared rows. */
export function attackSize(cleared:number,combo:number,targetLevel=1):number {
 if(cleared<=0 || cleared===1&&combo<=1)return 0;
 return Math.min(MAX_GARBAGE_CELLS,cleared+combo+Math.ceil(targetLevel/2));
}
export function receiveAttack(state:GameState,cells:number,seed:number,from?:number,experience=0):GameState {
 if(state.status==='over')return state;
 if(!Number.isInteger(cells)||cells<4||cells>MAX_GARBAGE_CELLS)throw new RangeError('Attack size must be between 4 and 20 cells');
 if(from!==undefined&&(!Number.isInteger(from)||from<0||from>3))throw new RangeError('Invalid attack sender');
 if(!Number.isFinite(experience)||experience<0)throw new RangeError('Invalid attack experience');
 const adjusted=adjustExperience(state,experience),accepted=(adjusted.experienceShift??0)-(state.experienceShift??0);
 const shape={...(accepted?{attackExperience:accepted}:{}),...complexShape(cells,seededRandom(seed)),color:'garbage',garbage:true,...(from!==undefined?{attackFrom:from}:{})};
 return {...adjusted,incoming:[...state.incoming,shape]};
}
export function fits(board: string[][], piece: Piece): boolean {
 return piece.cells.every(c => {
  const x = piece.x + c.x, y = piece.y + c.y;
  return x >= 0 && x < board[0].length && y < board.length && y >= -4 && (y < 0 || !board[y][x]);
 });
}
export function ghostY(state: GameState): number {
 let y = state.active.y;
 while (fits(state.board, { ...state.active, y: y + 1 })) y++;
 return y;
}
export function clearRows(board: string[][]): { board: string[][]; count: number; rows:{y:number;colors:string[]}[] } {
 const remaining = board.filter(row => row.some(cell => !cell));
 const count = board.length - remaining.length;
 return { board: [...Array.from({ length: count }, () => Array<string>(board[0].length).fill('')), ...remaining], count, rows:board.flatMap((colors,y)=>colors.every(Boolean)?[{y,colors:[...colors]}]:[]) };
}
function lock(state: GameState, random: Random): GameState {
 const used=collectBlock(state.collection,state.active);
 if (state.active.cells.some(c => state.active.y + c.y < 0)) return { ...state,collection:used,status:'over' };
 const board = state.board.map(row => [...row]);
 for (const c of state.active.cells) board[state.active.y + c.y][state.active.x + c.x] = state.active.color;
 const cleared = clearRows(board);
 const combo=cleared.count?state.combo+cleared.count:0;
 const chain=cleared.count?state.chain+1:0;
 const lines=state.lines+cleared.count;
 const scoreGain=100*cleared.count**2+50*Math.max(0,combo-cleared.count)*cleared.count;
 const experienceGain=clearExperience(cleared.count,combo);
 const experienceBonus=(state.experienceBonus??0)+experienceGain-cleared.count*XP_PER_LINE;
 const cells=state.mode==='versus'&&!cleared.count?attackSize(state.combo,state.combo,0):0;
 const attackEvent:AttackEvent|null=cells?{id:state.pieces+1,lines:state.combo,combo:state.combo,cells}:state.attackEvent??null;
 const queued=takeNext({...state,experienceBonus},lines,random);
 const event:ClearEvent|null=cleared.count?{id:state.pieces+1,rows:cleared.rows,count:cleared.count,combo,chain,scoreGain,experienceGain,levelBefore:gameDifficulty(state).level,levelAfter:difficulty(lines,state.mode,state.experienceShift??0,experienceBonus).level,attackCells:0}:state.lastEvent;
 return {...state,...queued,collection:collectBlock(used,queued.active),board:cleared.board,lines,experienceBonus,combo,chain,bestCombo:Math.max(state.bestCombo,combo),pieces:state.pieces+1,score:state.score+scoreGain,lastClear:cleared.count,lastEvent:event,attackEvent,holdUsed:false,dropPending:false,dropDepth:undefined,fallMs:0,lockMs:0,lockResets:0,status:fits(cleared.board,queued.active)?'running':'over'};
}
function dropToBottom(state:GameState,y=ghostY(state)):GameState{
 const depth=Math.max(state.active.y,state.dropDepth??state.active.y);
 return {...state,active:{...state.active,y},score:state.score+Math.max(0,y-depth)*2,dropDepth:Math.max(depth,y),fallMs:0};
}
/** Pressure and completed CPU plans commit explicitly; player drop input gets a grace period. */
export function forceDrop(state:GameState,random:Random=Math.random):GameState{
 return state.status==='running'?lock(dropToBottom(state),random):state;
}
export function act(state: GameState, action: Action, random: Random = Math.random): GameState {
 if (state.status !== 'running') return state;
 if (action === 'hold') {
  if (state.holdUsed) return state;
  const held:Shape={cells:state.active.spawnCells??normalize(state.active.cells),color:state.active.color,...(state.active.garbage?{garbage:true}:{}),...(state.active.attackFrom!==undefined?{attackFrom:state.active.attackFrom}:{}),...(state.active.attackExperience?{attackExperience:state.active.attackExperience}:{})};
  const queued=state.held?{active:spawn(state.held),incoming:state.incoming,next:state.next,bag:state.bag,nextBaseIndex:state.nextBaseIndex}:takeNext(state,state.lines,random);
  return {...state,...queued,collection:collectBlock(collectBlock(state.collection,state.active),queued.active),held,holdUsed:true,dropPending:false,dropDepth:undefined,fallMs:0,lockMs:0,lockResets:0,status:fits(state.board,queued.active)?'running':'over'};
 }
 if (action === 'drop') {
  const y=ghostY(state);
  if(state.dropPending&&y===state.active.y)return forceDrop(state,random);
  return {...dropToBottom(state,y),dropPending:true,lockMs:state.dropPending?state.lockMs:0};
 }
 let active = { ...state.active };
 const wasGrounded = !fits(state.board, { ...active, y: active.y + 1 });
 if (action === 'rotate' || action === 'rotateBack') {
  const cells = rotate(active.cells, action === 'rotate');
  // Simple shared wall kicks also accommodate larger polyominoes.
  const reach=active.garbage?WIDTH-1:3;
  const offsets = [[0,0],...Array.from({length:reach},(_,i)=>[[-i-1,0],[i+1,0]]).flat(),[0,-1],[0,-2]];
  const candidate = offsets.map(([dx,dy]) => ({ ...active, cells, x: active.x + dx, y: active.y + dy })).find(p => fits(state.board, p));
  if (!candidate) return state;
  active = candidate;
 } else {
  active = { ...active, x: active.x + (action === 'left' ? -1 : action === 'right' ? 1 : 0), y: active.y + (action === 'down' ? 1 : 0) };
  if (!fits(state.board, active)) return state;
 }
 const reset = wasGrounded && state.lockResets < 12;
 return { ...state, active, score: state.score + (action === 'down' ? 1 : 0),
  fallMs: action === 'down' ? 0 : state.fallMs,
  lockMs: reset ? 0 : state.lockMs, lockResets: state.lockResets + (reset ? 1 : 0) };
}
export function advance(state: GameState, elapsed: number, random: Random = Math.random): GameState {
 if (state.status !== 'running' || elapsed <= 0 || !Number.isFinite(elapsed)) return state;
 let current = state;
 // Small simulation steps keep the lock delay independent of rendering frequency.
 while (elapsed > 0) {
  const step = Math.min(16, elapsed);
  elapsed -= step;
  const grounded = !fits(current.board, { ...current.active, y: current.active.y + 1 });
  current = { ...current, fallMs: current.fallMs + step };
  const interval=fallInterval(current);
  if (current.fallMs >= interval) {
   current = { ...current, fallMs: current.fallMs - interval };
   const active = { ...current.active, y: current.active.y + 1 };
   if (fits(current.board, active)) current = { ...current, active };
  }
  if (grounded) {
   current = { ...current, lockMs: current.lockMs + step };
   if (current.lockMs >= LOCK_MS) return lock(current, random);
  }
 }
 return current;
}
