import test from 'node:test';
import assert from 'node:assert/strict';
import {createTutorialHistory,TUTORIAL_STORAGE_KEY} from '../src/lib/services/tutorial-history.ts';
function fixture(){const values=new Map();return {values,storage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)}};}
test('only acknowledged modes persist across visits; host and participant devices keep separate histories',()=>{
 const a=fixture(),b=fixture(),host=createTutorialHistory(()=>a.storage),guest=createTutorialHistory(()=>b.storage);
 for(const mode of ['single','versus','coop'])assert.equal(host.has(mode),false);
 assert.equal(a.values.size,0);host.complete('coop');assert.equal(host.has('coop'),true);assert.equal(host.has('versus'),false);assert.equal(guest.has('coop'),false);
 const reloaded=createTutorialHistory(()=>a.storage);assert.equal(reloaded.has('coop'),true);assert.equal(reloaded.has('single'),false);
 reloaded.complete('single');const next=createTutorialHistory(()=>a.storage);assert.equal(next.has('single'),true);assert.equal(next.has('coop'),true);assert.equal(next.has('versus'),false);
});
test('malformed or unavailable storage never prevents play and session acknowledgements remain remembered',()=>{
 const a=fixture();a.values.set(TUTORIAL_STORAGE_KEY,'broken');const history=createTutorialHistory(()=>a.storage);assert.equal(history.has('coop'),false);history.complete('coop');assert.equal(createTutorialHistory(()=>a.storage).has('coop'),true);
 const denied=createTutorialHistory(()=>{throw Error('Storage denied');});assert.equal(denied.has('single'),false);denied.complete('single');assert.equal(denied.has('single'),true);assert.equal(denied.has('versus'),false);
});
