import {forcePlayerDrop} from '../src/lib/services/drop-control.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {compileModule} from 'svelte/compiler';

// Run the actual Svelte service, including its generated state handling.
const file=new URL('../src/lib/services/game.svelte.ts',import.meta.url);
const source=stripTypeScriptTypes(await readFile(file,'utf8')).replace(/from '(\.\/[^']+)\.js'/g,(_,path)=>`from '${new URL(path+'.ts',file).href}'`);
const compiled=compileModule(source,{filename:file.pathname,generate:'client'}).js.code.replace(/from ['"](\.\/[^'"]+)['"]/g,(_,path)=>`from '${new URL(path,file).href}'`).replace(/from ['"](svelte\/[^'"]+)['"]/g,(_,specifier)=>`from '${import.meta.resolve(specifier)}'`);
const {createGame}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
function storage(t){const old=globalThis.localStorage,data=new Map();globalThis.localStorage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};t.after(()=>{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;});return ()=>JSON.parse(data.get('polytris-versus-records-v1')??'[]');}
function played(){const game=createGame({mode:'versus',seed:42,rows:24});forcePlayerDrop(game);game.end();assert.equal(game.selectionPending,true);return game;}

test('abandoned record selection stays cancelled through repeated end/tick/confirm calls',t=>{
 const records=storage(t),game=played();game.discardRecord();assert.equal(game.selectionPending,false);
 game.tick(100);game.end();game.confirmSelection();assert.equal(game.selectionPending,false);assert.equal(records().length,0);
});
test('discarding an abandoned run permits a fresh round to save its own record',t=>{
 const records=storage(t),game=played();game.discardRecord();game.restart();forcePlayerDrop(game);game.end();assert.equal(game.selectionPending,true);game.confirmSelection();assert.equal(records().length,1);
});
test('disconnecting after a confirmed selection preserves the saved record',t=>{
 const records=storage(t),game=played();game.confirmSelection();assert.equal(records().length,1);game.discardRecord();game.confirmSelection();assert.equal(records().length,1);
});

test('computer runs marked before play never open a trophy picker or save a leaderboard entry',t=>{
 const records=storage(t),game=createGame({mode:'versus',seed:42,rows:24});
 for(let round=0;round<2;round++){
  if(round)game.restart();game.discardRecord();forcePlayerDrop(game);game.end();
  assert.equal(game.selectionPending,false);game.confirmSelection();assert.equal(records().length,0);
 }
});
