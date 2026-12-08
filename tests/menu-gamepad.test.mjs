import test from 'node:test';import assert from 'node:assert/strict';
import {createMenuGamepad} from '../src/lib/services/menu-gamepad.ts';import {defaultPad} from '../src/lib/services/control-bindings.ts';import {emberBindings} from '../src/lib/services/ember-controls.ts';
const pad=(buttons=[],axes=[0,0],index=0)=>({connected:true,index,axes,buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
test('menu pads support direction repeat, confirm/back edges and neutral arming between screens',()=>{
 const actions=[],menu=createMenuGamepad(()=>({gamepad:0,bindings:defaultPad}),action=>actions.push(action));
 menu.poll([pad([0])],0,true,'home');assert.deepEqual(actions,[]);menu.poll([pad()],1,true,'home');menu.poll([pad([13])],10,true,'home');menu.poll([pad([13])],100,true,'home');menu.poll([pad([13])],310,true,'home');assert.deepEqual(actions,['down','down']);
 menu.poll([pad()],320,true,'home');menu.poll([pad([0])],330,true,'home');menu.poll([pad([0])],1000,true,'options');assert.equal(actions.at(-1),'confirm');assert.equal(actions.length,3);
 menu.poll([pad()],1010,true,'options');menu.poll([pad([1])],1020,true,'options');assert.equal(actions.at(-1),'back');menu.poll([pad([0])],1030,false,'game');menu.poll([pad([0])],1040,true,'home');assert.equal(actions.length,4);
});
test('Ember mappings use x for Polytris C and apply selected pads to menu actions',()=>{
 const mapped=emberBindings({keys:{a:'KeyV',x:'KeyB',start:'Space'},pads:{a:5,b:6,x:7},axes:{},padIndex:2});assert.equal(mapped.keyboard.c,'KeyB');assert.deepEqual(mapped.bindings.c,[['button:7']]);
 const actions=[],menu=createMenuGamepad(()=>mapped,a=>actions.push(a));menu.poll([pad([],[],2)],0,true,'home');menu.poll([pad([5],[],0)],1,true,'home');assert.deepEqual(actions,[]);menu.poll([pad([5],[],2)],2,true,'home');assert.deepEqual(actions,['confirm']);assert.equal(emberBindings({padIndex:NaN}),null);
});
