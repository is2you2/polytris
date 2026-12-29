import type {CanvasView} from './canvas-renderer.ts';
import {dimensions} from './game-rules.ts';
import {centredBoardSpace} from './board-profile.ts';
const boards=new WeakMap<string[][],Map<string,string[][]>>();
/** A pixel-aligned camera changes presentation only, never world collision coordinates. */
export function projectCoopCamera(view:CanvasView,width:number,height:number):CanvasView{
 if(view.mode!=='coop'||!view.coopPlayers?.length)return view;
 const total=view.state.board[0].length,focus=view.coopPlayers.find(p=>p.playerId===(view.cameraPlayerId??view.playerId))??view.coopPlayers[0],shape=dimensions(focus.state.active.cells);
 const cell=Math.max(8,Math.floor((height-16)/view.state.board.length));
 const columns=Math.min(total,Math.max(8,shape.width+2,Math.floor(centredBoardSpace(width)/cell)));
 if(columns>=total)return view;
 const offset=Math.max(0,Math.min(total-columns,Math.round(focus.state.active.x+shape.width/2-columns/2)));
 let cache=boards.get(view.state.board);if(!cache){cache=new Map();boards.set(view.state.board,cache);}const key=`${offset}:${columns}`;
 let board=cache.get(key);if(!board){board=view.state.board.map(row=>row.slice(offset,offset+columns));if(cache.size>=8)cache.clear();cache.set(key,board);}
 const state=(s:CanvasView['state'])=>({...s,board:board!,active:{...s.active,x:s.active.x-offset}});
 return {...view,state:state(focus.state),camera:{offset,columns,total,playerId:focus.playerId},
  coopPlayers:view.coopPlayers.map(p=>({...p,state:state(p.state)})),
  drops:view.drops?.map(drop=>({...drop,piece:{...drop.piece,x:drop.piece.x-offset}})),
  effects:view.effects?.map(effect=>({...effect,event:{...effect.event,rows:effect.event.rows.map(row=>({...row,colors:row.colors.slice(offset,offset+columns)}))}}))};
}
