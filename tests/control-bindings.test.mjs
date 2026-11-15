import test from 'node:test';
import assert from 'node:assert/strict';
import { keyboardChord, defaultKeyboard, defaultPad, padTokens, padActive, validKeyboard, validPad, activePadControls } from '../src/lib/services/control-bindings.ts';
import { loadRuns, saveRun, steamEntries, submitSteamRun, MODE_BOARDS } from '../src/lib/services/leaderboard.ts';

test('keyboard chords include modifiers and exclude modifier-only presses',()=>{
 const event={code:'KeyQ',ctrlKey:true,altKey:false,shiftKey:true,metaKey:false};
 assert.equal(keyboardChord(event),'Ctrl+Shift+KeyQ');
 assert.equal(keyboardChord({...event,code:'ShiftLeft'}),'');
 assert.ok(validKeyboard(defaultKeyboard));assert.equal(validKeyboard({a:'bad+value'}),false);
});
test('gamepad supports button chords, sticks, neutral release and validated saved bindings',()=>{
 const pad={buttons:[{pressed:true},{pressed:true}],axes:[-.9,0]};
 const tokens=padTokens(pad);
 assert.ok(padActive([['button:0','button:1']],tokens));
 assert.equal(padActive([['button:0','button:2']],tokens),false);
 assert.ok(padActive(defaultPad.left,tokens));
 assert.equal(padActive(defaultPad.left,[]),false);
 assert.ok(validPad(defaultPad));assert.equal(validPad({...defaultPad,a:[[]]}),false);
});
test('records are stored and loaded independently per mode while legacy solo records remain readable',()=>{
 const map=new Map();const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
 const run={id:'solo',score:100,lines:2,combo:2,level:1,recordedAt:1};
 saveRun(storage,run);saveRun(storage,{...run,id:'vs',mode:'versus',score:200});saveRun(storage,{...run,id:'coop',mode:'coop',score:300});
 assert.deepEqual(loadRuns(storage).map(r=>r.id),['solo']);
 assert.deepEqual(loadRuns(storage,'versus').map(r=>r.id),['vs']);
 assert.deepEqual(loadRuns(storage,'coop').map(r=>r.id),['coop']);
});
test('Steam requests use distinct boards for each mode',async()=>{
 const requests=[];const bridge={async list(request){requests.push(request);return [];},async submit(request){requests.push(request);return {changed:true,rank:1};}};
 for(const mode of ['single','versus','coop']){
  await steamEntries(bridge,'global',mode);
  assert.equal(requests.at(-1).board,MODE_BOARDS[mode]);
  await submitSteamRun(bridge,{mode,id:mode,score:1,lines:0,combo:0,level:1,recordedAt:1});
  assert.equal(requests.at(-1).board,MODE_BOARDS[mode]);
 }
});

test('a full gamepad chord takes priority over its individual button binding',()=>{
 const bindings={...defaultPad,c:[['button:0','button:4']]};
 assert.deepEqual(activePadControls(bindings,['button:0','button:4']),['c']);
 assert.deepEqual(activePadControls(bindings,['button:0']),['a']);
});
