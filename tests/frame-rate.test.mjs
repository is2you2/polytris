import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameRateLimit} from '../src/lib/services/frame-rate.ts';

test('30fps gate drops excess frames on 60/120/144Hz clocks without catch-up bursts',()=>{
 for(const hz of [60,120,144]){
  const limit=createFrameRateLimit(30),times=[];
  for(let tick=0;tick<hz;tick++){const now=tick*1000/hz;if(limit.accept(now))times.push(now);}
  assert.ok(times.length<=30);for(let i=1;i<times.length;i++)assert.ok(times[i]-times[i-1]>=1000/60-0.01);
  assert.equal(limit.accept(5000),true);assert.equal(limit.accept(5001),false);
  limit.reset();assert.equal(limit.accept(5001),true);
 }
});
