import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {WebSocket} from 'ws';
import {desktopPort,startDesktopServer,trustedGameFrame} from '../electron/runtime.mjs';

test('desktop port validation preserves a stable default and permits an explicit isolated test port',()=>{
 assert.equal(desktopPort(),8100);assert.equal(desktopPort('0'),0);assert.equal(desktopPort('9000'),9000);
 for(const value of ['-1','65536','NaN','8100.5',''])assert.throws(()=>desktopPort(value));
});
test('native quit accepts only the local game main frame, never a remote or child frame',()=>{
 const frame={url:'http://127.0.0.1:8100/'},contents={mainFrame:frame},window={webContents:contents,isDestroyed:()=>false};
 assert.equal(trustedGameFrame({sender:contents,senderFrame:frame},window,'http://127.0.0.1:8100'),true);
 assert.equal(trustedGameFrame({sender:{},senderFrame:frame},window,'http://127.0.0.1:8100'),false);
 assert.equal(trustedGameFrame({sender:contents,senderFrame:{url:frame.url}},window,'http://127.0.0.1:8100'),false);
 frame.url='http://192.168.0.20:8100/';assert.equal(trustedGameFrame({sender:contents,senderFrame:frame},window,'http://127.0.0.1:8100'),false);
 assert.equal(trustedGameFrame({},undefined,'http://127.0.0.1:8100'),false);
});
test('embedded desktop serves static files, HTTP and WS on one port, persists ICE outside the app and stops cleanly',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'polytris-desktop-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 const appRoot=join(directory,'app'),userData=join(directory,'profile');await mkdir(join(appRoot,'server','build'),{recursive:true});await writeFile(join(appRoot,'server','build','index.html'),'<title>POLYTRIS</title>');
 const runtime=await startDesktopServer({appRoot,userData,port:0});t.after(()=>runtime.stop());assert.match(runtime.origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 assert.match(await (await fetch(runtime.origin)).text(),/POLYTRIS/);assert.equal((await (await fetch(runtime.origin+'/api/network')).json()).port,runtime.port);
 const settings={iceServers:[{urls:['stun:example.com:3478']}]};assert.equal((await fetch(runtime.origin+'/api/rtc-settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(settings)})).status,200);
 assert.deepEqual(JSON.parse(await readFile(join(userData,'server','rtc-settings.json'),'utf8')),settings);
 const created=await (await fetch(runtime.origin+'/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'versus',playerCount:2})})).json();
 const socket=new WebSocket(runtime.origin.replace('http:','ws:')+'/ws');t.after(()=>socket.terminate());await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
 const joined=new Promise(resolve=>socket.on('message',data=>{const message=JSON.parse(data);if(message.type==='joined')resolve(message);}));socket.send(JSON.stringify({type:'join',roomId:created.roomId,role:'host',hostToken:created.hostToken}));assert.equal((await joined).playerId,0);
 const closed=new Promise(resolve=>socket.once('close',resolve));await runtime.stop();await closed;assert.equal(runtime.stop(),runtime.stop());await assert.rejects(()=>fetch(runtime.origin+'/api/health'));
 const restarted=await startDesktopServer({appRoot,userData,port:runtime.port});t.after(()=>restarted.stop());assert.deepEqual(await (await fetch(restarted.origin+'/api/rtc-settings')).json(),settings);await restarted.stop();
});
test('missing desktop build fails without starting a server',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'polytris-desktop-missing-'));t.after(()=>rm(directory,{recursive:true,force:true}));await assert.rejects(()=>startDesktopServer({appRoot:directory,userData:directory,port:0}),/build is missing/);
});
