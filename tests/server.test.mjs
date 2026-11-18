import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createPolytrisServer } from '../server/app.js';
import { discoverAddresses, originFor } from '../server/network.js';

const lan=[{interface:'wifi',address:'192.168.10.3',family:'IPv4'}];
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fixture(t,options={}){
 const server=createPolytrisServer({addresses:lan,...options});
 const info=await server.start({host:'127.0.0.1',port:0});
 t.after(()=>server.stop());
 const base=`http://127.0.0.1:${info.port}`;
 return {server,info,base,ws:`ws://127.0.0.1:${info.port}/ws`,request:async(path,init)=>{const response=await fetch(base+path,init);return {status:response.status,data:await response.json()};}};
}
function post(data){return {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)};}
async function room(f,playerCount=3){const r=await f.request('/api/rooms',post({mode:'coop',playerCount}));assert.equal(r.status,201);return r.data;}
async function client(t,url,options={}){
 const socket=new WebSocket(url,options),queue=[],waiting=[];
 const closed=new Promise(resolve=>socket.once('close',(code)=>resolve(code)));
 socket.on('message',data=>{const value=JSON.parse(data.toString());const index=waiting.findIndex(w=>w.predicate(value));if(index<0)queue.push(value);else{const waiter=waiting.splice(index,1)[0];clearTimeout(waiter.timer);waiter.resolve(value);}});
 await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
 t.after(()=>socket.terminate());
 return {
  socket,queue,closed,
  send:message=>socket.send(typeof message==='string'?message:JSON.stringify(message)),
  next(predicate){
   if(typeof predicate==='string'){const type=predicate;predicate=m=>m.type===type;}
   const index=queue.findIndex(predicate);if(index>=0)return Promise.resolve(queue.splice(index,1)[0]);
   return new Promise((resolve,reject)=>{const waiter={predicate,resolve,timer:setTimeout(()=>{waiting.splice(waiting.indexOf(waiter),1);reject(Error('Timed out waiting for server message'));},2000)};waiting.push(waiter);});
  }
 };
}
async function host(t,f,r){const c=await client(t,f.ws);c.send({type:'join',roomId:r.roomId,role:'host',hostToken:r.hostToken});assert.equal((await c.next('joined')).playerId,0);return c;}
async function participant(t,f,r){const c=await client(t,f.ws);c.send({type:'join',roomId:r.roomId,role:'participant'});const joined=await c.next('joined');return {...c,joined};}

test('network discovery caches only host addresses, filters loopback/link-local IPv6 and brackets IPv6 URLs',()=>{
 const found=discoverAddresses({lo:[{family:'IPv4',address:'127.0.0.1',internal:true}],wifi:[{family:'IPv4',address:'192.168.10.3',internal:false},{family:6,address:'fd12::3',internal:false},{family:'IPv6',address:'fe80::1',internal:false}],duplicate:[{family:4,address:'192.168.10.3',internal:false}]});
 assert.equal(found.length,2);assert.equal(found[0].address,'192.168.10.3');assert.equal(originFor('fd12::3',8101),'http://[fd12::3]:8101');assert.ok(!JSON.stringify(found).includes('mac'));
});
test('HTTP APIs expose LAN invitations with room ID and keep the host token private',async t=>{
 const f=await fixture(t,{clientPort:8100});
 assert.equal((await f.request('/api/health')).data.ok,true);
 const network=(await f.request('/api/network')).data;assert.equal(network.addresses[0].clientOrigin,'http://192.168.10.3:8100');
 const r=await room(f);assert.match(r.joinUrls[0],new RegExp(`^http://192\\.168\\.10\\.3:8100/\\?room=${r.roomId}$`));assert.ok(r.hostToken);
 const publicRoom=(await f.request(`/api/rooms/${r.roomId}`)).data;assert.equal(publicRoom.hostToken,undefined);assert.equal(publicRoom.slots.length,3);
 assert.equal((await f.request('/api/rooms',post({mode:'solo',playerCount:2}))).status,400);
 assert.equal((await f.request('/api/rooms',post({mode:'coop',playerCount:5}))).status,400);
 assert.equal((await f.request('/api/rooms',post([]))).status,400);
 assert.equal((await f.request('/api/rooms',{...post({}),body:'{'})).data.error,'INVALID_JSON');
 assert.equal((await f.request('/api/rooms',post({padding:'x'.repeat(5000)}))).status,413);
 assert.equal((await f.request('/api/rooms',{...post({mode:'coop',playerCount:2}),headers:{'Content-Type':'application/json',Origin:'https://unrelated.example'}})).status,403);
});
test('signaling forms a host-only star, isolates rooms and rejects spoofing/malformed messages',async t=>{
 const f=await fixture(t),r=await room(f),h=await host(t,f,r),p1=await participant(t,f,r),p2=await participant(t,f,r);
 const other=await room(f,2),otherHost=await host(t,f,other);
 const invalid=await client(t,f.ws);invalid.send({type:'join',roomId:r.roomId,role:'host',hostToken:'wrong'});assert.equal((await invalid.next('error')).code,'INVALID_HOST_TOKEN');
 const full=await client(t,f.ws);full.send({type:'join',roomId:r.roomId,role:'participant'});assert.equal((await full.next('error')).code,'ROOM_FULL');
 h.send({type:'signal',to:p1.joined.playerId,generation:p1.joined.generation,signal:{type:'offer',sdp:'v=0\r\n'}});
 const offer=await p1.next('signal');assert.equal(offer.from,0);assert.equal(offer.to,1);assert.equal(offer.signal.type,'offer');
 p1.send({type:'signal',from:99,to:0,signal:{type:'answer',sdp:'v=0\r\n'}});const answer=await h.next('signal');assert.equal(answer.from,1);assert.equal(answer.generation,1);
 p1.send({type:'signal',to:2,signal:{type:'ice',candidate:null}});assert.equal((await p1.next('error')).code,'INVALID_TARGET');assert.equal(p2.queue.filter(m=>m.type==='signal').length,0);
 h.send({type:'signal',to:2,generation:1,signal:{type:'ice',candidate:{candidate:'candidate:1',sdpMid:'0',sdpMLineIndex:0}}});assert.equal((await p2.next('signal')).signal.candidate.candidate,'candidate:1');
 p1.send({type:'signal',signal:{type:'offer',sdp:'no'}});assert.equal((await p1.next('error')).code,'INVALID_SIGNAL_DIRECTION');
 p1.send('{');assert.equal((await p1.next('error')).code,'INVALID_JSON');
 p1.send({type:'chat',from:99,text:'hello'});assert.equal((await h.next('chat')).from,1);assert.equal((await p2.next('chat')).text,'hello');assert.equal(otherHost.queue.filter(m=>m.type==='chat'||m.type==='signal').length,0);
});
test('participant disconnection releases only its slot; replacements inherit the slot but not stale signaling',async t=>{
 const f=await fixture(t),r=await room(f),h=await host(t,f,r),p1=await participant(t,f,r),p2=await participant(t,f,r);
 p1.socket.close();await p1.closed;const left=await h.next('peer-left');assert.equal(left.playerId,1);assert.equal(left.releaseAll,true);
 const replacement=await participant(t,f,r);assert.equal(replacement.joined.playerId,1);assert.equal(replacement.joined.generation,2);assert.equal(p2.joined.playerId,2);
 h.send({type:'signal',to:1,generation:1,signal:{type:'offer',sdp:'stale'}});assert.equal((await h.next('error')).code,'STALE_GENERATION');
 h.send({type:'signal',to:1,generation:2,signal:{type:'offer',sdp:'fresh'}});assert.equal((await replacement.next('signal')).signal.sdp,'fresh');
 replacement.send({type:'chat',text:'new controller'});const chat=await h.next('chat');assert.equal(chat.from,1);assert.equal(chat.generation,2);
 const view=(await f.request(`/api/rooms/${r.roomId}`)).data;assert.equal(view.slots[1].connected,true);assert.equal(view.slots[2].connected,true);
 h.socket.close();await h.closed;assert.equal((await replacement.next('room-closed')).reason,'host-disconnected');assert.equal((await f.request(`/api/rooms/${r.roomId}`)).status,404);
});
test('heartbeat detects a silent participant and frees its slot without ending the host session',async t=>{
 const f=await fixture(t,{heartbeatMs:30}),r=await room(f,2),h=await host(t,f,r);
 const silent=await client(t,f.ws,{autoPong:false});silent.send({type:'join',roomId:r.roomId,role:'participant'});await silent.next('joined');
 const left=await h.next('peer-left');assert.equal(left.playerId,1);assert.equal(left.releaseAll,true);await silent.closed;
 const replacement=await participant(t,f,r);assert.equal(replacement.joined.generation,2);
});
test('unclaimed rooms expire and unjoined sockets are cleaned up',async t=>{
 const f=await fixture(t,{pendingRoomMs:30,heartbeatMs:15,joinTimeoutMs:30}),r=await room(f,2);
 const unjoined=await client(t,f.ws);await unjoined.closed;await delay(20);
 assert.equal((await f.request(`/api/rooms/${r.roomId}`)).status,404);
});
test('server/build hosting supports invitations and immutable assets without exposing sibling files or symlinks',async t=>{
 const temp=await mkdtemp(join(tmpdir(),'polytris-server-'));t.after(()=>rm(temp,{recursive:true,force:true}));
 const build=join(temp,'build');await mkdir(join(build,'_app','immutable'),{recursive:true});await writeFile(join(build,'index.html'),'<h1>Polytris</h1>');await writeFile(join(build,'_app','immutable','entry.js'),'export {};');await writeFile(join(temp,'private.txt'),'secret');await symlink(join(temp,'private.txt'),join(build,'escape.txt'));
 const f=await fixture(t,{staticDir:build});
 const root=await fetch(`${f.base}/?room=abcdef123456`);assert.equal(await root.text(),'<h1>Polytris</h1>');
 const head=await fetch(`${f.base}/`,{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
 const asset=await fetch(`${f.base}/_app/immutable/entry.js`);assert.match(asset.headers.get('cache-control'),/immutable/);assert.match(asset.headers.get('content-type'),/javascript/);
 assert.equal((await f.request('/escape.txt')).status,404);assert.equal((await f.request('/%2e%2e/private.txt')).status,404);assert.equal((await f.request('/api/unknown')).status,404);
});

test('only the host starts a full room; match seed is shared and retained for replacement slots',async t=>{
 const f=await fixture(t),r=await room(f,2),h=await host(t,f,r);
 h.send({type:'start'});assert.equal((await h.next('error')).code,'MATCH_NOT_READY');
 const p=await participant(t,f,r);p.send({type:'start'});assert.equal((await p.next('error')).code,'HOST_ONLY');
 h.send({type:'start'});const start=await h.next('match-start'),remote=await p.next('match-start');assert.deepEqual(start.match,remote.match);assert.ok(Number.isInteger(start.match.seed));assert.equal(start.match.sequenceVersion,1);
 h.send({type:'start'});assert.equal((await h.next('error')).code,'MATCH_ALREADY_STARTED');
 p.socket.close();await p.closed;await h.next('peer-left');const replacement=await participant(t,f,r);assert.deepEqual(replacement.joined.room.match,start.match);
});

test('only the host can release a failed RTC slot and stale releases cannot evict its replacement',async t=>{
 const f=await fixture(t),r=await room(f,2),h=await host(t,f,r),p=await participant(t,f,r);
 await h.next('peer-joined');
 p.send({type:'drop-peer',to:1,generation:1});assert.equal((await p.next('error')).code,'HOST_ONLY');
 h.send({type:'drop-peer',to:1,generation:0});assert.equal((await h.next('error')).code,'STALE_GENERATION');
 h.send({type:'drop-peer',to:1,generation:1});const left=await h.next('peer-left');assert.equal(left.releaseAll,true);assert.equal(left.playerId,1);await p.closed;
 const replacement=await participant(t,f,r);assert.equal(replacement.joined.generation,2);await h.next('peer-joined');
 h.send({type:'drop-peer',to:1,generation:1});assert.equal((await h.next('error')).code,'STALE_GENERATION');
 assert.equal((await f.request(`/api/rooms/${r.roomId}`)).data.slots[1].connected,true);
});

test('local controllers and QR peers atomically share slots, with partial room rosters and safe replacement',async t=>{
 const f=await fixture(t),r=await room(f,4),h=await host(t,f,r);
 h.send({type:'claim-local',requestId:'keyboard'});const local=await h.next('local-claimed');assert.equal(local.playerId,1);assert.equal(local.generation,1);
 const p=await participant(t,f,r);assert.equal(p.joined.playerId,2);assert.equal(p.joined.room.slots[1].owner,'local');assert.equal(p.joined.room.slots[2].owner,'remote');
 p.send({type:'claim-local',requestId:'spoof'});assert.equal((await p.next('error')).code,'HOST_ONLY');
 h.send({type:'claim-local',requestId:'occupied',playerId:2});const rejected=await h.next('error');assert.equal(rejected.requestId,'occupied');assert.equal(rejected.code,'ROOM_FULL');
 h.send({type:'start'});const match=(await h.next('match-start')).match;assert.deepEqual(match.playerIds,[0,1,2]);
 const late=await client(t,f.ws);late.send({type:'join',roomId:r.roomId,role:'participant'});assert.equal((await late.next('error')).code,'ROOM_FULL');
 h.send({type:'release-local',requestId:'release',playerId:1,generation:1});await h.next('local-released');const replacement=await participant(t,f,r);assert.equal(replacement.joined.playerId,1);assert.equal(replacement.joined.generation,2);
 h.send({type:'release-local',requestId:'stale',playerId:1,generation:1});assert.equal((await h.next('error')).code,'ROOM_FULL');assert.equal((await f.request(`/api/rooms/${r.roomId}`)).data.slots[1].owner,'remote');
});
test('a local-only pair starts a network-capable room without filling four seats',async t=>{
 const f=await fixture(t),r=await room(f,4),h=await host(t,f,r);
 h.send({type:'claim-local',requestId:'local'});await h.next('local-claimed');h.send({type:'start'});assert.deepEqual((await h.next('match-start')).match.playerIds,[0,1]);
});

test('initial participant viewport is validated and delivered before host creates its stream',async t=>{
 const f=await fixture(t),r=await room(f,2),h=await host(t,f,r),p=await client(t,f.ws);
 p.send({type:'join',roomId:r.roomId,role:'participant',viewport:{width:390,height:844}});await p.next('joined');const joined=await h.next('peer-joined');assert.deepEqual(joined.viewport,{width:390,height:844});
 const other=await room(f,2),otherHost=await host(t,f,other),bad=await client(t,f.ws);bad.send({type:'join',roomId:other.roomId,role:'participant',viewport:{width:0,height:Infinity}});assert.equal((await bad.next('error')).code,'INVALID_VIEWPORT');assert.equal((await f.request(`/api/rooms/${other.roomId}`)).data.slots[1].connected,false);
});
