import test from 'node:test';
import assert from 'node:assert/strict';
import { SOLO_BOARD,RECORDS_KEY,MAX_SCORE,loadRuns,saveRun,localEntries,submitSteamRun,steamEntries,newRunId } from '../src/lib/services/leaderboard.ts';
function storage(initial='[]'){const data=new Map([[RECORDS_KEY,initial]]);return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};}
const run=(id,score,recordedAt=1)=>({id,score,recordedAt,lines:12,combo:6,level:3});
test('local records retain top 20 runs, deduplicate game-over saves and rank by score',()=>{
 const s=storage();for(let i=0;i<25;i++)saveRun(s,run(`run-${i}`,i*100,i+1));
 saveRun(s,run('run-24',2400,25));const saved=loadRuns(s);assert.equal(saved.length,20);assert.equal(saved[0].score,2400);assert.equal(saved.at(-1).score,500);
 const list=localEntries(saved);assert.equal(list.length,10);assert.equal(list[0].rank,1);assert.equal(list[0].name,'나의 한 판');
});
test('malformed or unavailable browser storage does not break reading records',()=>{
 assert.deepEqual(loadRuns(storage('{')),[]);assert.deepEqual(loadRuns(storage('{}')),[]);
 assert.deepEqual(loadRuns({getItem(){throw Error('blocked');},setItem(){}}),[]);
 assert.equal(saveRun({getItem(){return null;},setItem(){throw Error('blocked');}},run('one',100)).length,1);
 const mixed=storage(JSON.stringify([run('good',50),{...run('bad',50),score:NaN},{...run('bad2',50),combo:-1}]));assert.equal(loadRuns(mixed).length,1);
 assert.throws(()=>saveRun(storage(),run('bad',MAX_SCORE+1)));
});
test('Steam bridge uses a versioned solo board and compact details without submitting local history',async()=>{
 let uploaded;const bridge={async submit(request){uploaded=request;return {changed:true,rank:7};},async list(){return [];}};
 const result=await submitSteamRun(bridge,run('one',900));assert.equal(result.rank,7);assert.deepEqual(uploaded,{board:SOLO_BOARD,score:900,details:[1,12,6,3]});
 let request;bridge.list=async value=>{request=value;return [{id:'steam-user',rank:5,name:'플레이어',score:900,lines:12,combo:6,level:3,isSelf:true}];};
 assert.equal((await steamEntries(bridge,'friends'))[0].rank,5);assert.deepEqual(request,{board:SOLO_BOARD,scope:'friends',limit:10});
 bridge.list=async()=>[{rank:-1}];await assert.rejects(()=>steamEntries(bridge,'global'));
});
test('run IDs remain available outside secure-context HTTP',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'crypto');Object.defineProperty(globalThis,'crypto',{value:undefined,configurable:true});
 try{const first=newRunId(),second=newRunId();assert.ok(first.startsWith('local-'));assert.notEqual(first,second);}finally{if(original)Object.defineProperty(globalThis,'crypto',original);else delete globalThis.crypto;}
});
