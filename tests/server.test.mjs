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
 const info=await server.start({host:options.bindHost ?? '127.0.0.1',port:0});
 t.after(()=>server.stop());
 const base=`http://${options.bindHost ?? '127.0.0.1'}:${info.port}`;
 return {server,info,base,ws:`ws://${options.bindHost ?? '127.0.0.1'}:${info.port}/ws`,request:async(path,init)=>{const response=await fetch(base+path,init);return {status:response.status,data:await response.json()};}};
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
 assert.equal((await f.request('/api/rooms',post({mode:'coop',playerCount:65}))).status,400);
 assert.equal((await f.request('/api/rooms',post([]))).status,400);
 assert.equal((await f.request('/api/rooms',{...post({}),body:'{'})).data.error,'INVALID_JSON');
 assert.equal((await f.request('/api/rooms',post({padding:'x'.repeat(5000)}))).status,413);
 assert.equal((await f.request('/api/rooms',{...post({mode:'coop',playerCount:2}),headers:{'Content-Type':'application/json',Origin:'https://unrelated.example'}})).status,201);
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
 const crossOriginAsset=await fetch(`${f.base}/_app/immutable/entry.js`,{headers:{Origin:'http://192.168.0.36:8100'}});assert.equal(crossOriginAsset.status,200);assert.equal(await crossOriginAsset.text(),'export {};');assert.equal(crossOriginAsset.headers.get('access-control-allow-origin'),'*');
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

test('viewer metadata uses participant-only WS relay with server-owned slot identity',async t=>{
 const f=await fixture(t),r=await room(f,3),h=await host(t,f,r),p=await participant(t,f,r),other=await participant(t,f,r);
 p.send({type:'remote-control',from:99,generation:999,control:{type:'viewport',width:390,height:844}});const event=await h.next('remote-control');assert.equal(event.from,1);assert.equal(event.generation,1);assert.deepEqual(event.control,{type:'viewport',width:390,height:844});assert.equal(other.queue.filter(m=>m.type==='remote-control').length,0);
 p.send({type:'remote-control',control:{type:'viewer-ready'}});assert.equal((await h.next('remote-control')).control.type,'viewer-ready');
 p.send({type:'remote-control',control:{type:'pointer',x:.5,y:.25}});assert.deepEqual((await h.next('remote-control')).control,{type:'pointer',x:.5,y:.25});
 p.send({type:'remote-control',control:{type:'pointer',x:2,y:0}});assert.equal((await p.next('error')).code,'INVALID_CONTROL');
 h.send({type:'remote-control',control:{type:'viewer-ready'}});assert.equal((await h.next('error')).code,'PARTICIPANT_ONLY');
});

// A newly connected interface need not exist in the startup discovery snapshot.
test('receiving interface origins can load APIs and join WebSocket rooms even with an empty address snapshot', async t=>{
 const f=await fixture(t,{addresses:[],bindHost:'127.0.0.2'});
 const response=await fetch(`${f.base}/api/rooms`,{...post({mode:'coop',playerCount:2}),headers:{'Content-Type':'application/json',Origin:f.base}});
 assert.equal(response.status,201);const r=await response.json();await host(t,f,r);
 const guest=await client(t,f.ws,{origin:f.base});guest.send({type:'join',roomId:r.roomId,role:'participant'});assert.equal((await guest.next('joined')).playerId,1);
 const rejected=await fetch(`${f.base}/api/network`,{headers:{Origin:'http://unrelated.example'}});assert.equal(rejected.status,200);
});

test('loopback proxy accepts a current LAN origin missing from the startup snapshot', async t=>{
 const address=discoverAddresses().find(entry=>entry.family==='IPv4');
 if(!address){t.skip('No LAN interface available');return;}
 const f=await fixture(t,{addresses:[],clientPort:8100}),r=await room(f,2);
 await host(t,f,r);
 const guest=await client(t,f.ws,{origin:originFor(address.address,8100)});
 guest.send({type:'join',roomId:r.roomId,role:'participant'});
 assert.equal((await guest.next('joined')).playerId,1);
});

test('arbitrary browser origins can connect and exchange room signaling', async t=>{
 const f=await fixture(t),r=await room(f,2),h=await host(t,f,r);
 const guest=await client(t,f.ws,{origin:'https://remote.example:9443'});
 guest.send({type:'join',roomId:r.roomId,role:'participant'});
 assert.equal((await guest.next('joined')).playerId,1);
 h.send({type:'signal',to:1,generation:1,signal:{type:'offer',sdp:'v=0\r\n'}});
 assert.equal((await guest.next('signal')).signal.type,'offer');
});

test('ICE settings validate, persist across server restart, and reach both peers at join',async t=>{
 const temp=await mkdtemp(join(tmpdir(),'polytris-rtc-'));t.after(()=>rm(temp,{recursive:true,force:true}));
 const path=join(temp,'rtc.json'),f=await fixture(t,{rtcSettingsPath:path});
 const settings={iceServers:[{urls:['stun:example.com:3478']},{urls:['turn:example.com:3478?transport=udp','turns:example.com:5349'],username:'test-user',credential:'test-password'}]};
 const put=value=>({method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
 const saved=await f.request('/api/rtc-settings',put(settings));assert.equal(saved.status,200);assert.deepEqual(saved.data,settings);
 assert.equal((await f.request('/api/rtc-settings',put({iceServers:[{urls:'https://example.com'}]}))).status,400);
 const denied=await f.request('/api/rtc-settings',{...put({iceServers:[]}),headers:{'Content-Type':'application/json',Origin:'https://foreign.example'}});assert.equal(denied.status,403);
 const second=await fixture(t,{rtcSettingsPath:path});assert.deepEqual((await second.request('/api/rtc-settings')).data,settings);
 const r=await room(second,2),h=await client(t,second.ws,{origin:'https://host.example'});
 h.send({type:'join',roomId:r.roomId,role:'host',hostToken:r.hostToken});assert.deepEqual((await h.next('joined')).rtcConfiguration,settings);
 const guest=await client(t,second.ws,{origin:'https://guest.example'});guest.send({type:'join',roomId:r.roomId,role:'participant'});
 assert.deepEqual((await guest.next('joined')).rtcConfiguration,settings);assert.deepEqual((await h.next('peer-joined')).rtcConfiguration,settings);
 assert.equal((await second.request(`/api/rooms/${r.roomId}`)).data.rtcConfiguration,undefined);
 const updated={iceServers:[{urls:['stun:updated.example:3478']}],externalAddress:'https://play.example.com:8443'};
 assert.equal((await second.request('/api/rtc-settings',put(updated))).status,200);
 assert.deepEqual((await h.next('rtc-settings')).rtcConfiguration,{iceServers:updated.iceServers});
 assert.deepEqual((await guest.next('rtc-settings')).rtcConfiguration,{iceServers:updated.iceServers});
 const changed=m=>m.type==='room-state'&&m.room.joinUrls.some(url=>url.includes('play.example.com'));
 const hostRoom=(await h.next(changed)).room,guestRoom=(await guest.next(changed)).room;
 assert.ok(hostRoom.joinUrls.includes(`https://play.example.com:8443/?room=${r.roomId}`));assert.deepEqual(guestRoom.joinUrls,hostRoom.joinUrls);
 assert.equal((await second.request('/api/network')).data.externalAddress,updated.externalAddress);
 assert.equal((await second.request('/api/rtc-settings',put({...updated,externalAddress:'javascript:alert(1)'}))).status,400);
 assert.equal((await second.request('/api/rtc-settings',put({...updated,externalAddress:'https://user:secret@example.com'}))).status,400);
 const restarted=await fixture(t,{rtcSettingsPath:path});assert.deepEqual((await restarted.request('/api/rtc-settings')).data,updated);
 assert.equal((await second.request('/api/rtc-settings',put({iceServers:[]}))).status,200);
 assert.ok(!(await h.next(m=>m.type==='room-state'&&!m.room.joinUrls.some(url=>url.includes('play.example.com')))).room.joinUrls.some(url=>url.includes('play.example.com')));

});


test('participant pixel ratio is validated and relayed with both initial and resized viewport',async t=>{
 const f=await fixture(t),r=await room(f,2),h=await host(t,f,r),p=await client(t,f.ws);
 p.send({type:'join',roomId:r.roomId,role:'participant',viewport:{width:390,height:844,pixelRatio:0}});assert.equal((await p.next('error')).code,'INVALID_VIEWPORT');
 p.send({type:'join',roomId:r.roomId,role:'participant',viewport:{width:390,height:844,pixelRatio:3}});await p.next('joined');assert.deepEqual((await h.next('peer-joined')).viewport,{width:390,height:844,pixelRatio:3});
 p.send({type:'remote-control',control:{type:'viewport',width:844,height:390,pixelRatio:99}});assert.equal((await p.next('error')).code,'INVALID_CONTROL');
 p.send({type:'remote-control',control:{type:'viewport',width:844,height:390,pixelRatio:3}});assert.deepEqual((await h.next('remote-control')).control,{type:'viewport',width:844,height:390,pixelRatio:3});
});

test('versus computer slots reserve controllers, share the match seed, and reject stale ownership',async t=>{
 const f=await fixture(t),r=(await f.request('/api/rooms',post({mode:'versus',playerCount:4}))).data;
 const h=await host(t,f,r);
 const configure=async(playerId,level,generation)=>{const requestId=`cpu-${playerId}-${level}-${generation}`;h.send({type:'configure-computer',requestId,playerId,level,generation});return h.next(m=>m.requestId===requestId);};
 const first=await configure(1,'easy');assert.equal(first.type,'computer-configured');
 assert.equal((await configure(1,'hard',first.generation+1)).code,'STALE_GENERATION');
 assert.equal((await configure(1,'hard',first.generation)).type,'computer-configured');
 const p=await participant(t,f,r);assert.equal(p.joined.playerId,2);
 assert.equal(p.joined.room.slots[1].owner,'computer');assert.equal(p.joined.room.slots[1].botLevel,'hard');
 assert.equal((await configure(2,'easy')).code,'ROOM_FULL');
 const third=await configure(3,'normal');assert.equal(third.type,'computer-configured');
 p.send({type:'configure-computer',requestId:'unauthorized',playerId:1,level:null,generation:first.generation});
 assert.equal((await p.next(m=>m.requestId==='unauthorized')).code,'HOST_ONLY');
 h.send({type:'start'});const started=await h.next('match-start'),joined=await p.next('match-start');
 assert.deepEqual(started.match.playerIds,[0,1,2,3]);assert.equal(joined.match.seed,started.match.seed);
 assert.equal((await configure(1,null,first.generation)).code,'INVALID_REQUEST');
});

test('computer removal frees a slot and replacement generations protect the new controller',async t=>{
 const f=await fixture(t),r=(await f.request('/api/rooms',post({mode:'versus',playerCount:2}))).data,h=await host(t,f,r);
 h.send({type:'configure-computer',requestId:'add',playerId:1,level:'normal'});const added=await h.next('computer-configured');
 h.send({type:'configure-computer',requestId:'remove',playerId:1,level:null,generation:added.generation});await h.next('computer-configured');
 const p=await participant(t,f,r);assert.equal(p.joined.playerId,1);assert.ok(p.joined.generation>added.generation);
 h.send({type:'configure-computer',requestId:'stale',playerId:1,level:'hard',generation:added.generation});assert.equal((await h.next(m=>m.requestId==='stale')).code,'ROOM_FULL');
});

test('cooperative rooms keep human controllers and reject computer assignment',async t=>{
 const f=await fixture(t),r=await room(f),h=await host(t,f,r);
 h.send({type:'configure-computer',requestId:'coop-cpu',playerId:1,level:'normal'});
 assert.equal((await h.next(m=>m.requestId==='coop-cpu')).code,'INVALID_REQUEST');
 const p=await participant(t,f,r);assert.equal(p.joined.playerId,1);
});

test('participants relay only supported language tags to their host',async t=>{
 const f=await fixture(t),r=await room(f),h=await host(t,f,r),p=await participant(t,f,r);
 for(const language of ['ko','en','ja','zh']){p.send({type:'remote-control',control:{type:'language',language}});const message=await h.next('remote-control');assert.equal(message.from,1);assert.equal(message.generation,p.joined.generation);assert.deepEqual(message.control,{type:'language',language});}
 p.send({type:'remote-control',control:{type:'language',language:'../../invalid'}});assert.equal((await p.next('error')).code,'INVALID_CONTROL');
});

test('room size up to 64 and team assignments are host-only; local controllers remain capped at four',async t=>{
 const f=await fixture(t),r=(await f.request('/api/rooms',post({mode:'versus',playerCount:64}))).data,h=await host(t,f,r);
 h.send({type:'configure-room',playerCount:64,teamMode:true,requestId:'size'});await h.next(m=>m.requestId==='size');
 for(let id=1;id<=3;id++){h.send({type:'claim-local',playerId:id,requestId:String(id)});await h.next(m=>m.requestId===String(id));}
 h.send({type:'claim-local',playerId:4,requestId:'fifth'});assert.equal((await h.next('error')).code,'ROOM_FULL');
 const p=await participant(t,f,r);assert.equal(p.joined.playerId,4);p.send({type:'set-team',playerId:0,team:'B',requestId:'bad'});assert.equal((await p.next('error')).code,'HOST_ONLY');
 h.send({type:'set-team',playerId:2,team:'B',requestId:'team'});await h.next(m=>m.requestId==='team');h.send({type:'start'});const start=await h.next('match-start');assert.equal(start.match.teams[0],'A');assert.equal(start.match.teams[2],'B');assert.equal(start.match.playerIds.length,5);
});
