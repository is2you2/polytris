import test from 'node:test';import assert from 'node:assert/strict';import ts from 'typescript';import {readFileSync} from 'node:fs';
const raw=readFileSync(new URL('../src/lib/services/ember-socket.ts',import.meta.url),'utf8'),js=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function fixture(){let listener;const requests=[],sent=[];const api={onEvent(fn){listener=fn;return()=>{};},async request(method,params){requests.push({method,params});return {hostId:'host'};},send(to,value){sent.push({to,value});},chat:{publish:async()=>{},open:async()=>{}}};const exports={};new Function('exports','require',js)(exports,spec=>spec.includes('ember-session')?{getEmberSession:async()=>api}:spec.includes('descriptor')?{polytrisDescriptor:{}}:{});return {requests,sent,...exports,event:event=>listener(event)};}
const settle=()=>new Promise(r=>setImmediate(r));
test('guest joins through the existing Ember bridge and carries the assigned generation on signaling',async()=>{
 const f=fixture(),socket=new f.EmberGuestSocket(),messages=[];socket.onopen=()=>socket.send(JSON.stringify({type:'join'}));socket.onmessage=e=>messages.push(JSON.parse(e.data));await settle();assert.deepEqual(f.requests.map(r=>r.method),['join']);assert.equal(f.sent[0].to,'host');
 f.event({type:'rp:data',from:'stranger',data:{type:'joined',generation:99}});f.event({type:'rp:data',from:'host',data:{type:'joined',generation:7}});await settle();assert.equal(messages.length,1);
 socket.send(JSON.stringify({type:'signal',signal:{type:'answer',sdp:'answer'}}));assert.equal(f.sent.at(-1).value.generation,7);socket.close();assert.equal(f.requests.at(-1).method,'close');
});
