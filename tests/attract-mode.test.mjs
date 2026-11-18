import test from 'node:test';
import assert from 'node:assert/strict';
import {createAttractMode,DEMO_IDLE_MS} from '../src/lib/services/attract-mode.ts';
test('title demo waits for uninterrupted idle time and alternates single and four computer versus',()=>{
 const idle=createAttractMode(100);
 assert.equal(idle.tick(100+DEMO_IDLE_MS-1),null);
 idle.activity(1000);assert.equal(idle.tick(1000+DEMO_IDLE_MS-1),null);
 assert.equal(idle.tick(1000+DEMO_IDLE_MS),'single');assert.equal(idle.tick(999999),'single');
 assert.equal(idle.activity(1000000),true);assert.equal(idle.tick(1000001),null);
 assert.equal(idle.tick(1000000+DEMO_IDLE_MS),'versus');
 assert.equal(idle.activity(1100000),true);assert.equal(idle.activity(1100001),false);
 assert.equal(idle.tick(1100001+DEMO_IDLE_MS),'single');
});
