import test from 'node:test';import assert from 'node:assert/strict';
import {newGame,act} from '../src/lib/services/game-rules.ts';
import {newCoop,coopProjection,coopGhostY} from '../src/lib/services/coop-rules.ts';
import {createStateEncoder,createStateDecoder,packView,unpackView} from '../src/lib/services/state-protocol.ts';
const renderedActive=piece=>{const {spawnCells,...rest}=piece;return rest;};
const view=state=>({state,bestScore:0,ghost:true,mode:'versus',playerId:1,playerCount:4,menuIndex:0,time:0});
test('local rendering round trips board, menu and co-op collision ghosts without duplicating the team board',()=>{
 const coop=newCoop([0,1,2,3],123,28),v={...view(coopProjection(coop,1)),mode:'coop',coopPlayers:coop.players.map(p=>({playerId:p.id,state:coopProjection(coop,p.id),waiting:p.waiting,ghostY:coopGhostY(coop,p.id)}))};
 const packed=packView(v),decoded=unpackView(packed);assert.deepEqual(decoded.state.board,v.state.board);assert.equal(packed.coopPlayers[0].state.board,undefined);
 for(let i=0;i<4;i++){assert.deepEqual(decoded.coopPlayers[i].state.board,v.state.board);assert.deepEqual(decoded.coopPlayers[i].state.active,renderedActive(v.coopPlayers[i].state.active));assert.equal(decoded.coopPlayers[i].ghostY,v.coopPlayers[i].ghostY);}
});
test('lossy snapshots recover without waiting for a missing prior delta and stale frames cannot roll state back',()=>{
 const encoder=createStateEncoder(),decoder=createStateDecoder();let state=newGame({mode:'versus',seed:42});const initial=view(state),baseline=encoder.encode(initial,0);assert.deepEqual(decoder.accept(baseline).state.active,renderedActive(state.active));
 state=act(state,'left');const lost=encoder.encode({...view(state),time:50},50);state=act(state,'drop');const latest=encoder.encode({...view(state),time:100},100),decoded=decoder.accept(latest);
 assert.equal(decoded.state.pieces,1);assert.deepEqual(decoded.state.board,state.board);assert.equal(decoder.accept(lost),null);
 const replacement=encoder.encode(view(state),2100),next=encoder.encode({...view(act(state,'right')),time:2150},2150);assert.equal(decoder.accept(next),null);assert.ok(decoder.accept(replacement));assert.ok(decoder.accept(next));
});
test('selection collection is retained only when needed and patches reject prototype paths',()=>{
 const state=newGame({seed:42}),encoder=createStateEncoder(),decoder=createStateDecoder(),baseline=encoder.encode(view(state),0);decoder.accept(baseline);
 assert.throws(()=>decoder.accept({type:'state',version:1,id:2,base:1,patch:[[['__proto__','polluted'],true]]}));assert.equal({}.polluted,undefined);
 state.collection.shapes=[{cells:[{x:0,y:0}],color:'pink'}];assert.equal(unpackView(packView({...view(state),selectionPending:true})).state.collection.shapes.length,1);assert.equal(unpackView(packView(view(state))).state.collection.shapes.length,0);
});
test('a typical moving four-player VS view uses a fraction of video bandwidth',()=>{
 const encoder=createStateEncoder(),games=Array.from({length:4},(_,seed)=>newGame({mode:'versus',seed}));let bytes=0;
 for(let i=0;i<200;i++){games[1]=act(games[1],i%2?'left':'right');bytes+=Buffer.byteLength(JSON.stringify(encoder.encode({...view(games[1]),time:i*50,opponents:games.filter((_,id)=>id!==1).map((state,id)=>({playerId:id,state}))},i*50)));}
 assert.ok(bytes/10<40000,`${bytes/10} bytes/sec`);
});

test('leaving the lobby deletes optional fields without retransmitting the full view',()=>{
 const state=newGame({seed:1}),encoder=createStateEncoder(),decoder=createStateDecoder(),initial={...view(state),lobby:{playerId:1,mode:'versus',connected:2,capacity:4}};
 decoder.accept(encoder.encode(initial,0));const packet=encoder.encode({...view(state),time:50},50),decoded=decoder.accept(packet);
 assert.equal(decoded.lobby,undefined);const delta=encoder.encode({...view(state),time:100},100);assert.ok(JSON.stringify(delta).length<300);assert.equal(decoded.state.pieces,state.pieces);
});
