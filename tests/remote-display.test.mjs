import test from 'node:test';import assert from 'node:assert/strict';
import {createLatestFrame} from '../src/lib/services/remote-display.ts';
function frame(timestamp){return {timestamp,displayWidth:640,displayHeight:360,closed:0,close(){this.closed++;}};}
test('reference display retains only the latest arrival and releases replacements and consumed frames',()=>{
 const queue=createLatestFrame(),a=frame(1),b=frame(2),c=frame(3);queue.push(a);queue.push(b);queue.push(c);assert.equal(a.closed,1);assert.equal(b.closed,1);assert.equal(queue.take(),c);assert.equal(queue.take(),null);c.close();assert.equal(c.closed,1);
});
test('reference policy adds no timestamp ordering or age-based frame rejection',()=>{
 const queue=createLatestFrame(),a=frame(20),b=frame(19);queue.push(a);queue.push(b);assert.equal(a.closed,1);assert.equal(queue.take(),b);b.close();
});
test('disposal releases the pending frame before a replacement track is attached',()=>{
 const queue=createLatestFrame(),a=frame(200),b=frame(0);queue.push(a);queue.clear();assert.equal(a.closed,1);queue.push(b);queue.clear();assert.equal(b.closed,1);
});
