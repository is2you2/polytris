import test from 'node:test';import assert from 'node:assert/strict';
import {menuKey} from '../src/lib/services/menu-keyboard.ts';
const key=(key,code='',extra={})=>({key,code,ctrlKey:false,altKey:false,metaKey:false,isComposing:false,...extra});
test('Z and X confirm/back in menus, with native Enter and Escape retained',()=>{
 for(const event of [key('z','KeyZ'),key('Z','KeyZ'),key('Enter')])assert.equal(menuKey(event),'confirm');
 for(const event of [key('x','KeyX'),key('X','KeyX'),key('Escape')])assert.equal(menuKey(event),'back');
 assert.equal(menuKey(key('ArrowDown')),null);
});
test('typing fields, modified shortcuts and IME never invoke letter menu commands',()=>{
 for(const event of [key('z','KeyZ'),key('x','KeyX'),key('Enter')])assert.equal(menuKey(event,true),null);
 assert.equal(menuKey(key('Escape'),true),'back');
 for(const flag of ['ctrlKey','altKey','metaKey','isComposing'])for(const event of [key('z','KeyZ',{[flag]:true}),key('x','KeyX',{[flag]:true})])assert.equal(menuKey(event),null);
});
