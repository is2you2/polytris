import test from 'node:test';
import assert from 'node:assert/strict';
import { createControllerInput, keyboardButtons, padButtons } from '../src/lib/services/controller-input.ts';

test('local and JSON-transported controller values produce identical host actions',()=>{
 const local=[],remote=[];
 const a=createControllerInput(m=>local.push(m),()=>'running');
 const b=createControllerInput(m=>remote.push(m),()=>'running');
 const messages=[...['up','down','left','right','a','b','c','start'].flatMap(button=>[{type:'press',source:`device-${button}`,button},{type:'release',source:`device-${button}`,button}]),{type:'releaseAll'}];
 for(const message of messages){a(message);b(JSON.parse(JSON.stringify(message)));}
 assert.deepEqual(local,remote);
 assert.deepEqual(local.filter(m=>m.type==='press').map(m=>m.action),['rotate','rotateBack','left','right','drop','down','hold']);
 assert.ok(local.some(m=>m.type==='confirm'));
 assert.deepEqual(local.at(-1),{type:'releaseAll'});
});
test('controller menu navigation and confirmation are interpreted at the host',()=>{
 const sent=[];let status='paused';const receive=createControllerInput(m=>sent.push(m),()=>status);
 for(const button of ['up','down','a','b','c','start'])receive({type:'press',source:button,button});
 assert.deepEqual(sent,[{type:'navigate',direction:-1},{type:'navigate',direction:1},{type:'confirm'},{type:'command',command:'resume'},{type:'confirm'}]);
 status='over';sent.length=0;receive({type:'press',source:'a',button:'a'});receive({type:'press',source:'b',button:'b'});receive({type:'release',source:'left',button:'left'});
 assert.deepEqual(sent,[{type:'confirm'},{type:'command',command:'exit'},{type:'release',source:'left'}]);
});
test('keyboard and standard gamepad bind to the same logical controller buttons',()=>{
 assert.deepEqual(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyZ','KeyX','KeyC','Enter'].map(k=>keyboardButtons[k]),['up','down','left','right','a','b','c','start']);
 assert.deepEqual(Object.fromEntries(padButtons.map(b=>[b.button,b.control])),{0:'a',1:'b',2:'c',9:'start',12:'up',13:'down',14:'left',15:'right'});
});
