import test from 'node:test';import assert from 'node:assert/strict';
import {createLatestFrame} from '../src/lib/services/remote-display.ts';
function frame(timestamp){return {timestamp,displayWidth:640,displayHeight:360,closed:0,close(){this.closed++;}};}
test('display keeps only the newest decoded frame and releases every replaced frame immediately',()=>{
 const queue=createLatestFrame(),a=frame(1),b=frame(2),c=frame(3);queue.push(a,0);queue.push(b,1);queue.push(c,2);assert.equal(a.closed,1);assert.equal(b.closed,1);assert.equal(queue.take(3),c);assert.equal(queue.take(4),null);c.close();assert.equal(c.closed,1);
});
test('older timestamps and stale frames are discarded rather than replayed after a stall',()=>{
 const queue=createLatestFrame(100),a=frame(20),b=frame(19),same=frame(20);queue.push(a,0);assert.equal(queue.push(b,1),false);assert.equal(queue.push(same,2),false);assert.equal(b.closed,1);assert.equal(same.closed,1);assert.equal(queue.take(101),null);assert.equal(a.closed,1);const next=frame(21);queue.push(next,102);assert.equal(queue.take(103),next);next.close();
});
test('reconnection clears the pending frame and permits the new track timestamp origin',()=>{
 const queue=createLatestFrame(),a=frame(200),next=frame(0);queue.push(a,0);queue.clear();assert.equal(a.closed,1);assert.equal(queue.push(next,1),true);queue.clear();assert.equal(next.closed,1);
});
