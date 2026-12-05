import {forceDrop} from '../src/lib/services/game-rules.ts';
import {forcePlayerDrop} from '../src/lib/services/drop-control.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBotController } from '../src/lib/services/bot-controller.ts';
import { act, newGame } from '../src/lib/services/game-rules.ts';
const flush=()=>Promise.resolve();
function setup(level){
 let state=newGame({mode:'versus',seed:19}),resolve,requests=0,disposed=false;
 const actions=[],game={get state(){return state;},act(action){actions.push(action);state=act(state,action,()=>.5);},forceDrop(){actions.push('drop');state=forceDrop(state,()=>.5);}};
 const client={request(){requests++;return new Promise(r=>resolve=r);},dispose(){disposed=true;}};
 return {bot:createBotController(game,level,client),game,actions,get requests(){return requests;},get disposed(){return disposed;},complete(){resolve({actions:['drop']});}};
}
test('independent computer levels pace decisions and never execute a stale piece plan',async()=>{
 const easy=setup('easy'),hard=setup('hard');easy.bot.tick(350);hard.bot.tick(350);
 assert.equal(easy.requests,0);assert.equal(hard.requests,1);
 forcePlayerDrop(hard.game);hard.complete();await flush();hard.bot.tick(1);
 assert.deepEqual(hard.actions,['drop']);assert.equal(hard.requests,2);
 hard.complete();await flush();hard.bot.tick(1);assert.deepEqual(hard.actions,['drop','drop']);
 easy.bot.tick(750);assert.equal(easy.requests,1);easy.complete();await flush();easy.bot.tick(1);assert.deepEqual(easy.actions,['drop']);
 easy.bot.dispose();hard.bot.dispose();
});
test('disposed planners cannot control a new match after asynchronous completion',async()=>{
 const cpu=setup('normal');cpu.bot.tick(650);cpu.bot.dispose();cpu.complete();await flush();cpu.bot.tick(5000);
 assert.equal(cpu.disposed,true);assert.deepEqual(cpu.actions,[]);
});
