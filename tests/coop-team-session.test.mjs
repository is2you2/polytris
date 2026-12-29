import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {stripTypeScriptTypes} from 'node:module';import {compileModule} from 'svelte/compiler';
const file=new URL('../src/lib/services/coop-game.svelte.ts',import.meta.url),source=stripTypeScriptTypes(await readFile(file,'utf8'));
const compiled=compileModule(source,{filename:file.pathname,generate:'client'}).js.code.replace(/from ['"](\.\/[^'"]+)['"]/g,(_,path)=>`from '${new URL(path,file).href}'`).replace(/from ['"](svelte\/[^'"]+)['"]/g,(_,id)=>`from '${import.meta.resolve(id)}'`);
const {createCoopGame}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
test('real team session shares incoming XP/queue while each controller retains its own hold and activation notice',()=>{
 const cues=[],game=createCoopGame([0,2],42,24,cue=>cues.push(cue),false,'versus');game.receive(8,1,1,40);assert.equal(game.playerState(0).experienceShift,40);assert.equal(game.playerState(2).experienceShift,40);
 game.act(2,'drop');assert.equal(game.playerState(2).active.garbage,true);assert.equal(game.teamState.incoming.length,0);assert.equal(game.playerState(0).active.garbage,undefined);assert.ok(game.players.find(p=>p.playerId===2).attack);game.act(2,'hold');assert.equal(game.playerState(2).held.garbage,true);assert.equal(game.playerState(0).held,null);
 game.act(2,'drop');game.act(2,'hold');assert.equal(game.playerState(2).active.garbage,true);assert.equal(game.players.find(p=>p.playerId===2).attack,null);assert.equal(cues.filter(c=>c.kind==='attack').length,1);
});
test('CPU-only cooperative teams never block the result flow with a record selection',()=>{
 const game=createCoopGame([1,3],42,24,()=>{},false,'versus');game.discardRecord();game.end();assert.equal(game.teamState.status,'over');assert.equal(game.selectionPending,false);
});
