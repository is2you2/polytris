import {MAX_ROOM_PLAYERS} from './multiplayer-limits.ts';
import { collectBlock } from './block-collection.ts';
import { seededRandom, mixSeed } from './game-random.ts';
import { newGame, draw, dimensions, rotate, fits, clearRows, gameDifficulty, clearExperience, XP_PER_LINE, attackSize,versusPieceAt,fallInterval, LOCK_MS, type GameState, type Piece, type Shape, type Action } from './game-rules.ts';
export type CoopPlayer={id:number;game:GameState;waiting:boolean};
export type CoopState={team:GameState;players:CoopPlayer[]};
const playerColors=['cyan','pink','yellow','mint'];
function randomFor(game:GameState){return seededRandom(mixSeed(game.seed,game.nextBaseIndex));}
function next(game:GameState,lines:number){const drawn=game.mode==='versus'?{shape:versusPieceAt(game.seed,game.nextBaseIndex,gameDifficulty(game).experience,game.legacy),bag:game.bag}:draw(lines,game.bag,randomFor(game),'coop',game.experienceBonus??0,game.legacy);return {...game,active:spawn(game.next[0],0),next:[...game.next.slice(1),drawn.shape],bag:drawn.bag,nextBaseIndex:game.nextBaseIndex+1,fallMs:0,lockMs:0,lockResets:0};}
function nextFor(state:CoopState,game:GameState){game={...game,lines:state.team.lines,experienceShift:state.team.experienceShift,experienceBonus:state.team.experienceBonus};const gift=state.team.incoming[0];if(!gift)return next(game,state.team.lines);state.team.incoming=state.team.incoming.slice(1);return {...game,active:spawn(gift,0),fallMs:0,lockMs:0,lockResets:0};}
function spawn(shape:Shape,x:number):Piece{return {...shape,spawnCells:shape.cells,x,y:0};}
export function coopFits(state:CoopState,id:number,piece:Piece,boardOnly=false){
 if(!fits(state.team.board,piece))return false;
 return boardOnly||state.players.every(player=>player.id===id||player.waiting||Math.abs(player.game.active.x-piece.x)>player.game.active.cells.length+piece.cells.length||Math.abs(player.game.active.y-piece.y)>player.game.active.cells.length+piece.cells.length||!player.game.active.cells.some(a=>piece.cells.some(b=>player.game.active.x+a.x===piece.x+b.x&&player.game.active.y+a.y===piece.y+b.y)));
}
export function coopGhostY(state:CoopState,id:number){const player=state.players.find(p=>p.id===id);if(!player||player.waiting)return -8;let piece=player.game.active;while(coopFits(state,id,{...piece,y:piece.y+1}))piece={...piece,y:piece.y+1};return piece.y;}
/** Batch ghost computation avoids scanning every other controller for every fall cell. */
export function coopGhosts(state:CoopState){
 const occupied=new Map<string,number>(),result=new Map<number,number>();
 for(const p of state.players)if(!p.waiting)for(const c of p.game.active.cells)occupied.set(`${p.game.active.x+c.x},${p.game.active.y+c.y}`,p.id);
 for(const p of state.players){if(p.waiting){result.set(p.id,-8);continue;}let piece=p.game.active;
  const free=(candidate:Piece)=>fits(state.team.board,candidate)&&candidate.cells.every(c=>{const owner=occupied.get(`${candidate.x+c.x},${candidate.y+c.y}`);return owner===undefined||owner===p.id;});
  while(free({...piece,y:piece.y+1}))piece={...piece,y:piece.y+1};result.set(p.id,piece.y);
 }return result;
}
function clone(state:CoopState):CoopState{return {team:{...state.team},players:state.players.map(player=>({...player,game:{...player.game}}))};}
function placeSpawn(state:CoopState,player:CoopPlayer){
 state.team.collection=collectBlock(state.team.collection,player.game.active);
 const ordinal=state.players.indexOf(player),width=state.team.board[0].length,shape=player.game.active;
 const ideal=Math.round((ordinal+.5)*width/state.players.length-dimensions(shape.cells).width/2);
 const positions=Array.from({length:width},(_,x)=>x).sort((a,b)=>Math.abs(a-ideal)-Math.abs(b-ideal));
 const available=positions.filter(x=>coopFits(state,player.id,{...shape,x,y:0},true));
 if(!available.length){state.team.status='over';return;}
 const x=available.find(x=>coopFits(state,player.id,{...shape,x,y:0}));
 player.waiting=x===undefined;player.game.active={...shape,x:x??ideal,y:x===undefined?-4:0};
}
function refresh(state:CoopState){
 for(const player of state.players){player.game.board=state.team.board;player.game.status=state.team.status;player.game.lines=state.team.lines;player.game.experienceBonus=state.team.experienceBonus;player.game.experienceShift=state.team.experienceShift;}
 for(const player of state.players)if(player.waiting&&state.team.status==='running')placeSpawn(state,player);
 return state;
}
export function newCoop(playerIds:number[],seed:number,rows=24,legacy=false,mode:'coop'|'versus'='coop'):CoopState{
 if(playerIds.some(id=>!Number.isInteger(id)||id<0||id>=MAX_ROOM_PLAYERS)||playerIds.length<(mode==='versus'?1:2)||playerIds.length>MAX_ROOM_PLAYERS||new Set(playerIds).size!==playerIds.length)throw new RangeError('Co-op requires 2–64 distinct players');
 const team=newGame({mode,seed,rows,legacy});team.collection={maxCells:4,shapes:[]};team.board=Array.from({length:rows},()=>Array<string>(mode==='versus'?Math.max(10,playerIds.length*6):playerIds.length*6).fill(''));
 const players=playerIds.map((id,ordinal)=>{const game=newGame({mode,seed:mixSeed(seed,(mode==='versus'?ordinal:id)+1),rows,legacy});game.active.color=playerColors[id%playerColors.length];game.next=game.next.map(shape=>({...shape,color:playerColors[id%playerColors.length]}));return {id,game,waiting:true};});
 const state={team,players};players.forEach(player=>placeSpawn(state,player));return refresh(state);
}
export function coopProjection(state:CoopState,id:number):GameState{
 const own=state.players.find(player=>player.id===id)?.game??state.players[0].game;
 return {...own,...state.team,active:own.active,next:own.next,held:own.held,holdUsed:own.holdUsed,pieces:own.pieces};
}
function settle(state:CoopState,player:CoopPlayer){
 const active=player.game.active;
 if(active.cells.some(c=>active.y+c.y<0)){state.team.status='over';return refresh(state);}
 const board=state.team.board.map(row=>[...row]);
 for(const c of active.cells)board[active.y+c.y][active.x+c.x]=active.color;
 const cleared=clearRows(board),team=state.team;
 const combo=cleared.count?team.combo+cleared.count:0,chain=cleared.count?team.chain+1:0,lines=team.lines+cleared.count;
 const scoreGain=100*cleared.count**2+50*Math.max(0,combo-cleared.count)*cleared.count;
 const cells=team.mode==='versus'&&!cleared.count?attackSize(team.combo,team.combo,0):0;
 const attackEvent=cells?{id:team.pieces+1,lines:team.combo,combo:team.combo,cells}:team.attackEvent;
 const experienceGain=clearExperience(cleared.count,combo),experienceBonus=(team.experienceBonus??0)+experienceGain-cleared.count*XP_PER_LINE;
 state.team={...team,experienceBonus,attackEvent,board:cleared.board,collection:collectBlock(team.collection,active),pieces:team.pieces+1,lines,combo,chain,bestCombo:Math.max(team.bestCombo,combo),lastClear:cleared.count,score:team.score+scoreGain,lastEvent:cleared.count?{id:team.pieces+1,rows:cleared.rows,count:cleared.count,combo,chain,scoreGain,experienceGain,levelBefore:gameDifficulty(team).level,levelAfter:gameDifficulty({...team,lines,experienceBonus}).level,attackCells:0}:team.lastEvent};
 player.game=nextFor(state,{...player.game,experienceBonus,experienceShift:state.team.experienceShift,lines,pieces:player.game.pieces+1,holdUsed:false});
 if(!player.game.active.garbage)player.game.active.color=playerColors[player.id%playerColors.length];player.game.next=player.game.next.map(s=>({...s,color:playerColors[player.id%playerColors.length]}));player.waiting=true;
 // Collapsed settled rows can meet a live piece. Lift the live piece without changing its shape.
 for(const other of state.players)if(!other.waiting){
  while(!coopFits(state,other.id,other.game.active)&&other.game.active.y>-4)other.game.active={...other.game.active,y:other.game.active.y-1};
  if(!coopFits(state,other.id,other.game.active))state.team.status='over';
 }
 placeSpawn(state,player);return refresh(state);
}
export function coopAct(before:CoopState,id:number,action:Action):CoopState{
 if(before.team.status!=='running')return before;
 const original=before.players.find(player=>player.id===id);if(!original||original.waiting)return before;
 const state=clone(before),player=state.players.find(p=>p.id===id)!,game=player.game,active=game.active;
 if(action==='hold'){
  if(game.holdUsed)return before;
  const {x,y,spawnCells,...shape}=active;const held={...shape,cells:spawnCells??active.cells};
  player.game=game.held?{...game,active:spawn(game.held,0),fallMs:0,lockMs:0,lockResets:0}:nextFor(state,game);
  player.game.held=held;player.game.holdUsed=true;player.waiting=true;placeSpawn(state,player);return refresh(state);
 }
 if(action==='drop'){
  const y=coopGhostY(state,id);game.active={...active,y};state.team.score+=(y-active.y)*2;
  // Live controllers block falling, but cannot serve as settled ground.
  if(!coopFits(state,id,{...game.active,y:y+1},true))return settle(state,player);
  game.fallMs=0;return refresh(state);
 }
 let candidate:Piece|undefined;
 if(action==='rotate'||action==='rotateBack'){
  const cells=rotate(active.cells,action==='rotate');
  candidate=[[0,0],[-1,0],[1,0],[-2,0],[2,0],[-3,0],[3,0],[0,-1],[0,-2]].map(([dx,dy])=>({...active,cells,x:active.x+dx,y:active.y+dy})).find(piece=>coopFits(state,id,piece));
 }else {const piece={...active,x:active.x+(action==='left'?-1:action==='right'?1:0),y:active.y+(action==='down'?1:0)};if(coopFits(state,id,piece))candidate=piece;}
 if(!candidate)return before;
 const grounded=!coopFits(state,id,{...active,y:active.y+1},true);
 game.active=candidate;if(grounded&&game.lockResets<12){game.lockMs=0;game.lockResets++;}
 if(action==='down'){game.fallMs=0;state.team.score++;}
 return refresh(state);
}
export function coopAdvance(before:CoopState,elapsed:number):CoopState{
 if(before.team.status!=='running'||!Number.isFinite(elapsed)||elapsed<=0)return before;
 let state=clone(before);
 for(let remaining=Math.min(elapsed,1000);remaining>0&&state.team.status==='running';remaining-=16){
  const step=Math.min(16,remaining);
  // Resolve the lowest live pieces first; every mutation is still in this one host simulation.
  const ids=[...state.players].sort((a,b)=>b.game.active.y-a.game.active.y).map(p=>p.id);
  for(const id of ids){const player=state.players.find(p=>p.id===id)!;if(player.waiting)continue;
   const game=player.game;game.fallMs+=step;
   const interval=fallInterval(state.team);
   if(game.fallMs>=interval){game.fallMs-=interval;const piece={...game.active,y:game.active.y+1};if(coopFits(state,id,piece))game.active=piece;}
   if(!coopFits(state,id,{...game.active,y:game.active.y+1},true)){game.lockMs+=step;if(game.lockMs>=LOCK_MS)state=settle(state,player);}else game.lockMs=0;
   if(state.team.status==='over')break;
  }
  refresh(state);
 }
 return state;
}
