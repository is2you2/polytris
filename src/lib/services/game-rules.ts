// Rendering- and transport-independent rules, shared by future multiplayer modes.
export const WIDTH = 10;
export const HEIGHT = 20;
export const FALL_MS = 800;
export const LOCK_MS = 450;
export type Cell = { x: number; y: number };
export type Shape = { cells: Cell[]; color: string };
export type Piece = Shape & { x: number; y: number; spawnCells?: Cell[] };
export type GameState = {
 board: string[][];
 active: Piece;
 next: Shape[];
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
export function difficulty(lines: number) {
 const level = 1 + Math.floor(lines / 10);
 return { level, maxCells: Math.min(8, level + 3), complexChance: Math.min(.45, (level - 1) * .08), remaining: 10 - lines % 10 };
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
   if (!cells.some(c => c.x === candidate.x && c.y === candidate.y)) frontier.set(`${candidate.x},${candidate.y}`, candidate);
  }
  const choices = [...frontier.values()];
  cells.push(choices[Math.floor(random() * choices.length)]);
 }
 return { cells: normalize(cells), color: colors[(size - 2) % colors.length] };
}
function draw(lines: number, bag: number[], random: Random): { shape: Shape; bag: number[] } {
 const { maxCells, complexChance } = difficulty(lines);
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
export function newGame(random: Random = Math.random): GameState {
 let bag: number[] = [];
 const shapes: Shape[] = [];
 for (let i = 0; i < 4; i++) {
  const drawn = draw(0, bag, random);
  bag = drawn.bag;
  shapes.push(drawn.shape);
 }
 return { board: Array.from({ length: HEIGHT }, () => Array<string>(WIDTH).fill('')), active: spawn(shapes[0]), next: shapes.slice(1), held: null, holdUsed: false, bag, status: 'running', lines: 0, score: 0, combo: 0, bestCombo: 0, pieces: 0, lastClear: 0, fallMs: 0, lockMs: 0, lockResets: 0 };
}
export function fits(board: string[][], piece: Piece): boolean {
 return piece.cells.every(c => {
  const x = piece.x + c.x, y = piece.y + c.y;
  return x >= 0 && x < WIDTH && y < HEIGHT && y >= -4 && (y < 0 || !board[y][x]);
 });
}
export function ghostY(state: GameState): number {
 let y = state.active.y;
 while (fits(state.board, { ...state.active, y: y + 1 })) y++;
 return y;
}
export function clearRows(board: string[][]): { board: string[][]; count: number } {
 const remaining = board.filter(row => row.some(cell => !cell));
 const count = HEIGHT - remaining.length;
 return { board: [...Array.from({ length: count }, () => Array<string>(WIDTH).fill('')), ...remaining], count };
}
function lock(state: GameState, random: Random): GameState {
 if (state.active.cells.some(c => state.active.y + c.y < 0)) return { ...state, status: 'over' };
 const board = state.board.map(row => [...row]);
 for (const c of state.active.cells) board[state.active.y + c.y][state.active.x + c.x] = state.active.color;
 const cleared = clearRows(board);
 const combo = cleared.count ? state.combo + 1 : 0;
 const lines = state.lines + cleared.count;
 const drawn = draw(lines, state.bag, random);
 const active = spawn(state.next[0]);
 return { ...state, board: cleared.board, active, next: [...state.next.slice(1), drawn.shape], bag: drawn.bag,
  lines, combo, bestCombo: Math.max(state.bestCombo, combo), pieces: state.pieces + 1,
  score: state.score + 100 * cleared.count ** 2 + 50 * Math.max(0, combo - 1) * cleared.count,
  lastClear: cleared.count, holdUsed: false, fallMs: 0, lockMs: 0, lockResets: 0,
  status: fits(cleared.board, active) ? 'running' : 'over' };
}
export function act(state: GameState, action: Action, random: Random = Math.random): GameState {
 if (state.status !== 'running') return state;
 if (action === 'hold') {
  if (state.holdUsed) return state;
  const held: Shape = { cells: state.active.spawnCells ?? normalize(state.active.cells), color: state.active.color };
  const active = spawn(state.held ?? state.next[0]);
  let next = state.next;
  let bag = state.bag;
  if (!state.held) {
   const drawn = draw(state.lines, bag, random);
   next = [...next.slice(1), drawn.shape];
   bag = drawn.bag;
  }
  return { ...state, held, active, next, bag, holdUsed: true, fallMs: 0, lockMs: 0, lockResets: 0,
   status: fits(state.board, active) ? 'running' : 'over' };
 }
 if (action === 'drop') {
  const y = ghostY(state);
  return lock({ ...state, active: { ...state.active, y }, score: state.score + (y - state.active.y) * 2 }, random);
 }
 let active = { ...state.active };
 const wasGrounded = !fits(state.board, { ...active, y: active.y + 1 });
 if (action === 'rotate' || action === 'rotateBack') {
  const cells = rotate(active.cells, action === 'rotate');
  // Simple shared wall kicks also accommodate larger polyominoes.
  const offsets = [[0,0],[-1,0],[1,0],[-2,0],[2,0],[-3,0],[3,0],[0,-1],[0,-2]];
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
  if (current.fallMs >= FALL_MS) {
   current = { ...current, fallMs: current.fallMs - FALL_MS };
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
